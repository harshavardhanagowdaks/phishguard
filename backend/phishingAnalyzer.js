// Reusable phishing analysis logic (keeps /api/analyze behavior intact)

// ── Constants ────────────────────────────────────────────────────────────────

const SUSPICIOUS_WORDS = [
  "urgent",
  "verify",
  "click",
  "login",
  "password",
  "account",
  "bank",
  "click here",
  "login now",
];

const SUSPICIOUS_URL_KEYWORDS = ["login", "verify", "secure", "update", "bank"];

// A domain is flagged as suspicious if longer than 30 chars
// or contains a high-entropy segment (letters+digits mixed, 8+ chars).
const LONG_DOMAIN_THRESHOLD = 30;
const RANDOM_SEGMENT_RE = /(?=[a-z]*\d)(?=\d*[a-z])[a-z\d]{8,}/i;

const SHORTENER_DOMAINS = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "goo.gl",
  "ow.ly",
  "is.gd",
  "cutt.ly",
  "rebrand.ly",
  "buff.ly",
  "shorturl.at",
  "rb.gy",
  "tiny.one",
]);

const UNCOMMON_TLDS = new Set([
  "zip",
  "mov",
  "top",
  "xyz",
  "click",
  "country",
  "stream",
  "gq",
  "tk",
  "ml",
  "cf",
  "ga",
  "work",
  "rest",
  "cam",
  "quest",
]);

// ── Helpers ──────────────────────────────────────────────────────────────────

function extractURLs(text) {
  const urlRe = /https?:\/\/[^\s"'>)]+/gi;
  return text.match(urlRe) ?? [];
}

function getDomain(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return String(url ?? "").toLowerCase();
  }
}

function getTld(domain) {
  const parts = String(domain || "").split(".").filter(Boolean);
  return parts.length >= 2 ? parts[parts.length - 1] : "";
}

function isIpHostname(hostname) {
  const h = String(hostname || "");
  const ipv4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;
  const ipv6 = /^\[[0-9a-f:]+\]$/i;
  return ipv4.test(h) || ipv6.test(h);
}

function isShortenedURL(url) {
  const domain = getDomain(url);
  return SHORTENER_DOMAINS.has(domain);
}

function domainAnomalySignals(domain) {
  const signals = [];
  if (!domain) return signals;

  const tld = getTld(domain);
  if (tld && UNCOMMON_TLDS.has(tld)) signals.push(`Uncommon TLD ".${tld}"`);

  const hasMixedAlnum = RANDOM_SEGMENT_RE.test(domain);
  if (hasMixedAlnum) signals.push("Mixed letters+numbers pattern in domain");

  if (domain.length > LONG_DOMAIN_THRESHOLD) signals.push("Very long domain");

  // Unicode / punycode often used for lookalikes
  if (domain.includes("xn--")) signals.push("Punycode domain (possible lookalike)");

  // Many subdomains can be suspicious in phishing
  const dotCount = (domain.match(/\./g) || []).length;
  if (dotCount >= 4) signals.push("Many subdomains");

  return signals;
}

function isSuspiciousURL(url) {
  const domain = getDomain(url);
  const keywordHit = SUSPICIOUS_URL_KEYWORDS.some((kw) => domain.includes(kw));
  const tooLong = domain.length > LONG_DOMAIN_THRESHOLD;
  const randomLooking = RANDOM_SEGMENT_RE.test(domain);
  const shortened = isShortenedURL(url);
  const ipBased = isIpHostname(domain);
  const uncommonTld = UNCOMMON_TLDS.has(getTld(domain));
  return keywordHit || tooLong || randomLooking || shortened || ipBased || uncommonTld || domain.includes("xn--");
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

function parseFromHeader(fromHeader) {
  const raw = String(fromHeader || "").trim();
  // Examples:
  // "Name <email@domain.com>"
  // "email@domain.com"
  const m = raw.match(/<([^>]+)>/);
  const email = (m ? m[1] : raw).trim();
  const emailMatch = email.match(/([a-z0-9._%+-]+)@([a-z0-9.-]+\.[a-z]{2,})/i);
  const senderEmail = emailMatch ? emailMatch[0] : "";
  const senderDomain = emailMatch ? emailMatch[2].toLowerCase() : "";
  const displayName = raw.replace(/<[^>]+>/, "").replace(/^"|"$/g, "").trim();
  return { senderEmail, senderDomain, displayName };
}

function senderMismatchSignal(fromHeader) {
  const { senderEmail, senderDomain, displayName } = parseFromHeader(fromHeader);
  if (!senderDomain) return null;

  // If display name contains an email/domain-like token different from the actual sender domain.
  const domainLike = displayName.match(/([a-z0-9.-]+\.[a-z]{2,})/i);
  if (domainLike && domainLike[1] && domainLike[1].toLowerCase() !== senderDomain) {
    return `Sender display name mentions "${domainLike[1]}", but email domain is "${senderDomain}"`;
  }

  // If display name contains the sender domain but senderEmail is missing, ignore.
  if (senderEmail) {
    const emailLike = displayName.match(/([a-z0-9._%+-]+)@([a-z0-9.-]+\.[a-z]{2,})/i);
    if (emailLike && emailLike[2] && emailLike[2].toLowerCase() !== senderDomain) {
      return `Sender name contains "${emailLike[0]}", but actual sender is "${senderEmail}"`;
    }
  }

  return null;
}

function weightedRiskScore({
  keywordHits,
  suspiciousUrls,
  domainAnomalies,
  senderMismatch,
}) {
  const weights = {
    keyword: 10,
    suspiciousUrl: 25,
    domainAnomaly: 20,
    senderMismatch: 15,
  };

  const keywordPoints = Math.min(keywordHits.length * weights.keyword, 40); // cap keyword influence
  const urlPoints = Math.min(suspiciousUrls.length * weights.suspiciousUrl, 50); // cap url influence
  const domainPoints = domainAnomalies.length > 0 ? weights.domainAnomaly : 0;
  const senderPoints = senderMismatch ? weights.senderMismatch : 0;

  const raw = keywordPoints + urlPoints + domainPoints + senderPoints;
  return Math.max(0, Math.min(100, raw));
}

function buildIntelligentExplanation({
  keywords,
  suspiciousUrls,
  domainAnomalies,
  senderMismatch,
}) {
  const parts = [];

  if (keywords.length > 0) {
    parts.push(
      `Detected ${keywords.length} phishing-style keyword${keywords.length > 1 ? "s" : ""} (${keywords.join(
        ", "
      )}).`
    );
  }

  if (suspiciousUrls.length > 0) {
    const urlNotes = suspiciousUrls
      .slice(0, 3)
      .map((u) => {
        const d = getDomain(u);
        const notes = [];
        if (isShortenedURL(u)) notes.push("shortened link");
        if (isIpHostname(d)) notes.push("IP-based host");
        if (UNCOMMON_TLDS.has(getTld(d))) notes.push(`uncommon TLD ".${getTld(d)}"`);
        if (d.includes("xn--")) notes.push("lookalike-style domain");
        return notes.length ? `${u} (${notes.join(", ")})` : u;
      })
      .join("; ");
    parts.push(`Found ${suspiciousUrls.length} suspicious link${suspiciousUrls.length > 1 ? "s" : ""}: ${urlNotes}.`);
  }

  if (domainAnomalies.length > 0) {
    parts.push(`Domain reputation signals: ${domainAnomalies.slice(0, 3).join("; ")}.`);
  }

  if (senderMismatch) {
    parts.push(`Sender identity mismatch: ${senderMismatch}.`);
  }

  if (parts.length === 0) {
    return "No strong phishing signals were detected based on keywords, links, domain reputation, and sender identity checks.";
  }

  return parts.join(" ");
}

function analyzeEmailText(emailText, options = {}) {
  if (!emailText || typeof emailText !== "string") {
    const err = new Error("emailText is required and must be a string.");
    err.statusCode = 400;
    throw err;
  }

  // 1. Keyword analysis
  const keywords = matchedKeywords(emailText);
  const keywordReasons = keywords.map((w) => `Suspicious keyword: "${w}"`);

  // 2. URL analysis
  const urls = extractURLs(emailText);
  const flaggedURLs = urls.filter(isSuspiciousURL);
  const urlReasons = flaggedURLs.map((u) => `Suspicious URL detected: ${u}`);

  // 3. Domain reputation checks (from URLs)
  const uniqueDomains = Array.from(new Set(urls.map(getDomain).filter(Boolean)));
  const domainSignals = uniqueDomains.flatMap(domainAnomalySignals);

  // 4. Sender analysis (optional; passed from /api/emails)
  const senderMismatch = options.from ? senderMismatchSignal(options.from) : null;

  // 5. Weighted scoring model (ML-like)
  const riskScore = weightedRiskScore({
    keywordHits: keywords,
    suspiciousUrls: flaggedURLs,
    domainAnomalies: domainSignals,
    senderMismatch,
  });

  const risk = riskScore >= 70 ? "High" : riskScore >= 40 ? "Medium" : "Low";
  const explanation = buildIntelligentExplanation({
    keywords,
    suspiciousUrls: flaggedURLs,
    domainAnomalies: domainSignals,
    senderMismatch,
  });

  const reasons = [
    ...keywordReasons,
    ...urlReasons,
    ...(domainSignals.length ? domainSignals.map((s) => `Domain reputation: ${s}`) : []),
    ...(senderMismatch ? [`Sender mismatch: ${senderMismatch}`] : []),
  ];

  return {
    risk,
    riskScore,
    explanation,
    reasons,
    urls,
    recommendation: buildRecommendation(risk),
  };
}

module.exports = {
  analyzeEmailText,
};

