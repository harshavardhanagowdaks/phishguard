require("dotenv").config();

const express = require("express");
const session = require("express-session");
const cors = require("cors");

const { analyzeEmailText } = require("./phishingAnalyzer");
const {
  createOAuthClient,
  getAuthUrl,
  fetchLastInboxEmails,
  fetchCurrentUserEmail,
} = require("./gmail");

const app = express();
app.use(express.json());

// Allow frontend to call APIs with session cookies (OAuth token in session)
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || "http://localhost:5173";
app.use(
  cors({
    origin: FRONTEND_ORIGIN,
    credentials: true,
  })
);

app.use(
  session({
    secret: process.env.SESSION_SECRET || "dev_session_secret_change_me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
  })
);

// ── Constants ────────────────────────────────────────────────────────────────

const SUSPICIOUS_WORDS = [
  "urgent", "verify", "click", "login",
  "password", "account", "bank", "click here", "login now",
];

const SUSPICIOUS_URL_KEYWORDS = ["login", "verify", "secure", "update", "bank"];

// A domain is flagged as suspicious if longer than 30 chars
// or contains a high-entropy segment (letters+digits mixed, 8+ chars).
const LONG_DOMAIN_THRESHOLD = 30;
const RANDOM_SEGMENT_RE = /(?=[a-z]*\d)(?=\d*[a-z])[a-z\d]{8,}/i;

// ── Helpers ──────────────────────────────────────────────────────────────────

function extractURLs(text) {
  const urlRe = /https?:\/\/[^\s"'>)]+/gi;
  return text.match(urlRe) ?? [];
}

function getDomain(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

function isSuspiciousURL(url) {
  const domain = getDomain(url);
  const keywordHit = SUSPICIOUS_URL_KEYWORDS.some((kw) => domain.includes(kw));
  const tooLong     = domain.length > LONG_DOMAIN_THRESHOLD;
  const randomLooking = RANDOM_SEGMENT_RE.test(domain);
  return keywordHit || tooLong || randomLooking;
}

function matchedKeywords(text) {
  const lower = text.toLowerCase();
  return SUSPICIOUS_WORDS.filter((word) => lower.includes(word));
}

function calcRisk(hasKeywords, hasSuspiciousURLs) {
  if (hasKeywords && hasSuspiciousURLs) return "High";
  if (hasKeywords || hasSuspiciousURLs) return "Medium";
  return "Low";
}

function buildRecommendation(risk) {
  switch (risk) {
    case "High":
      return "High risk detected. Do not click any links or provide credentials. Report this email immediately.";
    case "Medium":
      return "Some suspicious signals found. Treat with caution and verify the sender through an official channel.";
    default:
      return "No obvious threats found. Stay cautious with unexpected emails from unknown senders.";
  }
}

function calcRiskScore(keywordCount, flaggedURLCount) {
  // Each keyword adds 10 pts, each flagged URL adds 20 pts, capped at 100
  return Math.min(keywordCount * 10 + flaggedURLCount * 20, 100);
}

function buildExplanation(keywords, flaggedURLs) {
  if (keywords.length === 0 && flaggedURLs.length === 0) {
    return "No suspicious signals were detected. The email appears clean.";
  }
  const parts = [];
  if (keywords.length > 0) {
    parts.push(
      `The email contains ${keywords.length} suspicious keyword${keywords.length > 1 ? "s" : ""} (${keywords.join(", ")}), commonly used in phishing to create urgency or trick users into acting.`
    );
  }
  if (flaggedURLs.length > 0) {
    parts.push(
      `It also includes ${flaggedURLs.length} suspicious URL${flaggedURLs.length > 1 ? "s" : ""} with characteristics typical of phishing links, such as misleading domains or sensitive keywords in the URL.`
    );
  }
  return parts.join(" ");
}

// ── Route ────────────────────────────────────────────────────────────────────

app.post("/api/analyze", (req, res) => {
  const { emailText } = req.body;

  try {
    const analysis = analyzeEmailText(emailText);
    return res.json(analysis);
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({ error: err.message || "Internal server error" });
  }
});

// ── Google OAuth (Gmail readonly) ─────────────────────────────────────────────

app.get("/auth/google", (req, res) => {
  try {
    const oauth2Client = createOAuthClient();
    const url = getAuthUrl(oauth2Client);
    return res.redirect(url);
  } catch (err) {
    return res.status(500).send(err.message || "OAuth init failed");
  }
});

app.get("/auth/google/callback", async (req, res) => {
  try {
    const code = req.query.code;
    if (!code) return res.status(400).send("Missing code");

    const oauth2Client = createOAuthClient();
    const { tokens } = await oauth2Client.getToken(code);

    req.session.googleTokens = tokens;

    const redirectTo = process.env.FRONTEND_REDIRECT_URL || `${FRONTEND_ORIGIN}/`;
    return res.redirect(redirectTo);
  } catch (err) {
    return res.status(500).send(err.message || "OAuth callback failed");
  }
});

app.post("/auth/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ error: "Failed to logout" });
    return res.json({ ok: true });
  });
});

function requireGoogleAuth(req, res, next) {
  if (!req.session?.googleTokens?.access_token) {
    return res.status(401).json({ error: "Not authenticated. Please login with Google." });
  }
  return next();
}

app.get("/api/me", requireGoogleAuth, async (req, res) => {
  try {
    const email = await fetchCurrentUserEmail(req.session.googleTokens);
    return res.json({ email });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to load profile" });
  }
});

// ── Fetch + Analyze Gmail Inbox ───────────────────────────────────────────────

app.get("/api/emails", requireGoogleAuth, async (req, res) => {
  try {
    const emails = await fetchLastInboxEmails(req.session.googleTokens, 10);

    const analyzed = emails.map((e) => {
      const combined = `${e.subject || ""}\n\n${e.snippet || ""}`.trim();
      const analysis = analyzeEmailText(combined, { from: e.sender });

      return {
        sender: e.sender || "",
        subject: e.subject || "",
        snippet: e.snippet || "",
        risk: analysis.risk,
        riskScore: analysis.riskScore,
        explanation: analysis.explanation,
        reasons: analysis.reasons,
        urls: analysis.urls,
        recommendation: analysis.recommendation
      };
    });

    return res.json(analyzed);
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to fetch emails" });
  }
});

// ── Start ────────────────────────────────────────────────────────────────────

const PORT = Number(process.env.PORT || 4000);
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
