export type GmailMailboxRef = {
  id: string;
  address: string;
};

export type GmailOAuthCredentials = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  topicName: string;
};

export type GmailEnv = {
  clientId: string;
  clientSecret: string;
  topicName: string;
  clientMailAddress: string;
  portalMailAddress: string;
  clientMailRefreshToken: string;
  portalMailRefreshToken: string;
};

const DEFAULT_CLIENT_MAIL = "support@pixofix.com";
const DEFAULT_PORTAL_MAIL = "orderdatadesh@gmail.com";
const PORTAL_MAIL_ALIASES = new Set([
  DEFAULT_PORTAL_MAIL,
  "cs.datadesh@gmail.com",
]);

export const GMAIL_OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
] as const;

export type GmailEnvSource = Record<string, string | undefined>;

function read(env: GmailEnvSource, key: string): string {
  return env[key]?.trim() ?? "";
}

export function readGmailEnv(env: GmailEnvSource = process.env): GmailEnv {
  return {
    clientId: read(env, "GMAIL_OAUTH_CLIENT_ID"),
    clientSecret: read(env, "GMAIL_OAUTH_CLIENT_SECRET"),
    topicName: read(env, "GMAIL_PUBSUB_TOPIC"),
    clientMailAddress:
      read(env, "GMAIL_CLIENT_MAIL_ADDRESS") || DEFAULT_CLIENT_MAIL,
    portalMailAddress:
      read(env, "GMAIL_PORTAL_MAIL_ADDRESS") || DEFAULT_PORTAL_MAIL,
    clientMailRefreshToken: read(env, "GMAIL_CLIENT_MAIL_REFRESH_TOKEN"),
    portalMailRefreshToken: read(env, "GMAIL_PORTAL_MAIL_REFRESH_TOKEN"),
  };
}

export function gmailCredentialsForAddress(
  address: string,
  env: GmailEnvSource = process.env,
): GmailOAuthCredentials | null {
  const config = readGmailEnv(env);
  if (!config.clientId || !config.clientSecret || !config.topicName) {
    return null;
  }

  const normalized = address.trim().toLowerCase();
  let refreshToken = "";
  if (normalized === config.clientMailAddress.toLowerCase()) {
    refreshToken = config.clientMailRefreshToken;
  } else if (
    normalized === config.portalMailAddress.toLowerCase() ||
    PORTAL_MAIL_ALIASES.has(normalized)
  ) {
    refreshToken = config.portalMailRefreshToken;
  }

  if (!refreshToken) {
    return null;
  }

  return {
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    refreshToken,
    topicName: config.topicName,
  };
}

export function hasGmailCredentials(
  address: string,
  env: GmailEnvSource = process.env,
): boolean {
  return gmailCredentialsForAddress(address, env) !== null;
}
