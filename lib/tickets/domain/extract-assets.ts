import { analyzeEmailResources } from "./email-resources";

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

export function extractFileLinks(
  textBody: string,
  htmlBody?: string,
): Array<{ url: string; host: string; provider: FileLinkProvider }> {
  const rawUrls = analyzeEmailResources({ textBody, htmlBody }).links.map((link) => link.url);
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

      const normalizedUrl = rawUrl;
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
