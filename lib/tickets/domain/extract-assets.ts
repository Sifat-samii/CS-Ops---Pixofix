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
