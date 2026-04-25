require("dotenv").config();   // ⭐ IMPORTANT — must be first

const { google } = require("googleapis");

function requireEnv(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`ENV ERROR: ${name} =`, v); // debug log
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return v;
}

function createOAuthClient() {
  const clientId = requireEnv("GOOGLE_CLIENT_ID");
  const clientSecret = requireEnv("GOOGLE_CLIENT_SECRET");
  const redirectUri = requireEnv("GOOGLE_REDIRECT_URI");

  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

function getAuthUrl(oauth2Client) {
  return oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: ["https://www.googleapis.com/auth/gmail.readonly"],
  });
}

function headerValue(headers, name) {
  const h = (headers ?? []).find(
    (x) => (x?.name ?? "").toLowerCase() === name.toLowerCase()
  );
  return h?.value ?? "";
}

async function fetchLastInboxEmails(tokens, maxResults = 10) {
  const oauth2Client = createOAuthClient();
  oauth2Client.setCredentials(tokens);

  const gmail = google.gmail({ version: "v1", auth: oauth2Client });

  const list = await gmail.users.messages.list({
    userId: "me",
    labelIds: ["INBOX"],
    maxResults,
  });

  const ids = (list.data.messages ?? [])
    .map((m) => m.id)
    .filter(Boolean);

  const messages = await Promise.all(
    ids.map(async (id) => {
      const msg = await gmail.users.messages.get({
        userId: "me",
        id,
        format: "metadata",
        metadataHeaders: ["Subject", "From"],
      });

      const headers = msg.data?.payload?.headers ?? [];

      return {
        id,
        subject: headerValue(headers, "Subject"),
        sender: headerValue(headers, "From"),
        snippet: msg.data?.snippet ?? "",
      };
    })
  );

  return messages;
}

async function fetchCurrentUserEmail(tokens) {
  const oauth2Client = createOAuthClient();
  oauth2Client.setCredentials(tokens);

  const gmail = google.gmail({ version: "v1", auth: oauth2Client });
  const profile = await gmail.users.getProfile({ userId: "me" });
  return profile.data?.emailAddress || "";
}

module.exports = {
  createOAuthClient,
  getAuthUrl,
  fetchLastInboxEmails,
  fetchCurrentUserEmail,
};