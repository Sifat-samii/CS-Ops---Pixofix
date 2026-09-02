const PLATFORM_NOTIFICATION_HOSTS = [
  "monday.com",
  "frame.io",
  "adobe.com",
  "dropbox.com",
  "dropboxmail.com",
  "dropboxusercontent.com",
  "wetransfer.com",
  "we.tl",
  "canto.com",
  "filecamp.com",
  "slack.com",
  "asana.com",
  "airtable.com",
  "clickup.com",
  "trello.com",
  "atlassian.net",
  "jira.com",
  "figma.com",
  "notion.so",
  "zoom.us",
  "tiktok.com",
  "microsoft.com",
  "office.com",
  "office365.com",
  "sharepointonline.com",
  "teams.microsoft.com",
  "email.teams.microsoft.com",
  "linkedin.com",
  "facebookmail.com",
  "docs.google.com",
  "drive-shares-noreply.google.com",
  "comments-noreply.google.com",
  "calendar-notification.google.com",
] as const;

export function senderHost(fromAddress: string): string {
  const trimmed = fromAddress.trim().toLowerCase();
  const angled = trimmed.match(/<([^>]+)>/);
  const email = (angled?.[1] ?? trimmed).trim();
  const at = email.lastIndexOf("@");
  if (at < 0 || at === email.length - 1) {
    return "";
  }
  return email.slice(at + 1);
}

export function isPlatformNotificationSender(fromAddress: string): boolean {
  const host = senderHost(fromAddress);
  if (!host) {
    return false;
  }
  return PLATFORM_NOTIFICATION_HOSTS.some(
    (platform) => host === platform || host.endsWith(`.${platform}`),
  );
}
