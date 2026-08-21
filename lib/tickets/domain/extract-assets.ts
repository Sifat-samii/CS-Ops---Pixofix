export const FILE_LINK_HOSTS = [
  "dropbox.com",
  "dropboxusercontent.com",
  "drive.google.com",
  "docs.google.com",
  "wetransfer.com",
  "we.tl",
  "canto.com",
  "filecamp.com",
  "frame.io",
] as const;

export type FileLinkHost = (typeof FILE_LINK_HOSTS)[number];

export type FileLinkProvider =
  | "DROPBOX"
  | "DRIVE"
  | "WETRANSFER"
  | "CANTO"
  | "FILECAMP"
  | "FRAME_IO"
  | "OTHER";

const TOKEN_QUERY_KEYS = new Set(["dl", "token", "sig", "raw"]);

function hostMatchesFileLinkHost(hostname: string): FileLinkHost | null {
  const lower = hostname.toLowerCase();

  for (const host of FILE_LINK_HOSTS) {
    if (lower === host || lower.endsWith(`.${host}`)) {
      return host;
    }
  }

  return null;
}

function providerForHost(host: FileLinkHost): FileLinkProvider {
  switch (host) {
    case "dropbox.com":
    case "dropboxusercontent.com":
      return "DROPBOX";
    case "drive.google.com":
    case "docs.google.com":
      return "DRIVE";
    case "wetransfer.com":
    case "we.tl":
      return "WETRANSFER";
    case "canto.com":
      return "CANTO";
    case "filecamp.com":
      return "FILECAMP";
    case "frame.io":
      return "FRAME_IO";
    default:
      return "OTHER";
  }
}

function hasTokenQueryKey(searchParams: URLSearchParams): boolean {
  for (const key of searchParams.keys()) {
    if (TOKEN_QUERY_KEYS.has(key.toLowerCase())) {
      return true;
    }
  }

  return false;
}

function normalizeStoredUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);

    if (hasTokenQueryKey(parsed.searchParams)) {
      parsed.search = "";
    }

    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function extractUrlsFromText(text: string): string[] {
  return text.match(/https?:\/\/[^\s<>"']+/gi) ?? [];
}

export function extractFileLinks(
  textBody: string,
  htmlBody?: string,
): Array<{ url: string; host: string; provider: FileLinkProvider }> {
  const combined = [textBody, htmlBody ?? ""].join("\n");
  const rawUrls = extractUrlsFromText(combined);
  const seen = new Set<string>();
  const results: Array<{
    url: string;
    host: string;
    provider: FileLinkProvider;
  }> = [];

  for (const rawUrl of rawUrls) {
    try {
      const parsed = new URL(rawUrl);
      const matchedHost = hostMatchesFileLinkHost(parsed.hostname);
      if (!matchedHost) {
        continue;
      }

      const normalizedUrl = normalizeStoredUrl(rawUrl);
      if (seen.has(normalizedUrl)) {
        continue;
      }
      seen.add(normalizedUrl);

      results.push({
        url: normalizedUrl,
        host: matchedHost,
        provider: providerForHost(matchedHost),
      });
    } catch {
      continue;
    }
  }

  return results;
}
