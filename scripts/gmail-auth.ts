import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { google } from "googleapis";

import {
  connectMailbox,
  parseGmailAuthPurpose,
} from "../lib/gmail/connect";
import {
  GMAIL_OAUTH_SCOPES,
  readGmailEnv,
  type GmailOAuthCredentials,
} from "../lib/gmail/credentials";
import { RealGmailAdapter } from "../lib/gmail/real";
import { createPrismaClient } from "../lib/prisma";

const LOOPBACK_PORT = 53682;
const REDIRECT_URI = `http://127.0.0.1:${LOOPBACK_PORT}/oauth2callback`;

async function obtainRefreshToken(
  clientId: string,
  clientSecret: string,
  loginHint: string,
): Promise<string> {
  const oauth2 = new google.auth.OAuth2(clientId, clientSecret, REDIRECT_URI);
  const state = randomBytes(16).toString("hex");
  const url = oauth2.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: [...GMAIL_OAUTH_SCOPES],
    state,
    login_hint: loginHint,
  });

  const code = await new Promise<string>((resolveCode, reject) => {
    const server = createServer((request, response) => {
      const requestUrl = new URL(
        request.url ?? "/",
        `http://127.0.0.1:${LOOPBACK_PORT}`,
      );
      if (requestUrl.pathname !== "/oauth2callback") {
        response.statusCode = 404;
        response.end();
        return;
      }
      if (requestUrl.searchParams.get("state") !== state) {
        response.statusCode = 400;
        response.end("Invalid state");
        server.close();
        reject(new Error("OAuth state mismatch"));
        return;
      }
      const nextCode = requestUrl.searchParams.get("code");
      if (!nextCode) {
        response.statusCode = 400;
        response.end("Missing code");
        server.close();
        reject(new Error("OAuth code missing"));
        return;
      }
      response.statusCode = 200;
      response.setHeader("Content-Type", "text/plain");
      response.end("Mailbox connected. You can close this tab.");
      server.close();
      resolveCode(nextCode);
    });
    server.on("error", reject);
    server.listen(LOOPBACK_PORT, "127.0.0.1", () => {
      console.info(`Open this URL as the mailbox owner:\n${url}\n`);
    });
    setTimeout(() => {
      server.close();
      reject(new Error("Timed out waiting for OAuth redirect"));
    }, 5 * 60 * 1000);
  });

  const { tokens } = await oauth2.getToken(code);
  if (!tokens.refresh_token) {
    throw new Error(
      "Google did not return a refresh token. Re-run with prompt=consent and ensure the OAuth client is a Desktop app.",
    );
  }
  return tokens.refresh_token;
}

async function mailboxGoogleUserId(
  credentials: GmailOAuthCredentials,
  expectedAddress: string,
): Promise<string> {
  const auth = new google.auth.OAuth2(
    credentials.clientId,
    credentials.clientSecret,
  );
  auth.setCredentials({ refresh_token: credentials.refreshToken });
  const gmail = google.gmail({ version: "v1", auth });
  const profile = await gmail.users.getProfile({ userId: "me" });
  const email = profile.data.emailAddress?.trim().toLowerCase();
  if (!email) {
    throw new Error("Gmail profile did not include an email address");
  }
  if (email !== expectedAddress) {
    throw new Error(
      `Authorized ${email} but expected ${expectedAddress}. Sign in as that mailbox.`,
    );
  }
  return email;
}

async function main() {
  const purpose = parseGmailAuthPurpose(process.argv);
  const revealRefreshToken = process.argv.includes("--show-refresh-token");
  const env = readGmailEnv();
  if (!env.clientId || !env.clientSecret) {
    throw new Error(
      "Set GMAIL_OAUTH_CLIENT_ID and GMAIL_OAUTH_CLIENT_SECRET in .env",
    );
  }
  if (!env.topicName) {
    throw new Error("Set GMAIL_PUBSUB_TOPIC in .env (projects/.../topics/...)");
  }

  const address =
    purpose === "PORTAL"
      ? env.portalMailAddress.toLowerCase()
      : env.clientMailAddress.toLowerCase();
  const tokenKey =
    purpose === "PORTAL"
      ? "GMAIL_PORTAL_MAIL_REFRESH_TOKEN"
      : "GMAIL_CLIENT_MAIL_REFRESH_TOKEN";
  let refreshToken =
    purpose === "PORTAL"
      ? env.portalMailRefreshToken
      : env.clientMailRefreshToken;

  if (!refreshToken) {
    if (!revealRefreshToken) {
      throw new Error(
        `No ${tokenKey} is configured. Re-run with --show-refresh-token in a private terminal for the one-time OAuth setup.`,
      );
    }
    refreshToken = await obtainRefreshToken(
      env.clientId,
      env.clientSecret,
      address,
    );
    console.info(
      `Add this to .env (do not commit it or copy terminal logs):\n${tokenKey}=${refreshToken}\n`,
    );
  }

  const credentials: GmailOAuthCredentials = {
    clientId: env.clientId,
    clientSecret: env.clientSecret,
    refreshToken,
    topicName: env.topicName,
  };
  const googleUserId = await mailboxGoogleUserId(credentials, address);
  const prisma = createPrismaClient();
  try {
    const connected = await connectMailbox(prisma, {
      address,
      googleUserId,
      adapter: new RealGmailAdapter({ credentials }),
    });
    console.info(
      `Watch started for ${address} at history ${connected.historyId}. Restart the worker after saving the refresh token.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

const entryPoint = process.argv[1]
  ? pathToFileURL(resolve(process.argv[1])).href
  : undefined;

if (entryPoint === import.meta.url) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error(`Gmail auth failed: ${message}`);
    process.exitCode = 1;
  });
}
