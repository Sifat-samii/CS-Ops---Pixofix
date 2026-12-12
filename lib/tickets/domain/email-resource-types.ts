export type EmailResourceKind = "FILE" | "BODY_IMAGE" | "DECORATIVE" | "UNKNOWN";

export type EmailAttachmentMetadata = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  gmailPartId?: string | null;
  contentId?: string | null;
  contentDisposition?: string | null;
  emailResourceKind?: EmailResourceKind;
};

export type EmailResourceSource = {
  messageId: string;
  fromAddress: string;
  sentAt: string;
  delivery: "SENT" | "HELD";
};

export type TicketResourceFile = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  scanStatus: string;
  sources: EmailResourceSource[];
};

export type TicketResourceLink = {
  id: string;
  url: string;
  title: string;
  host: string;
  sources: EmailResourceSource[];
};

export type TicketResourceGroup = {
  files: TicketResourceFile[];
  links: TicketResourceLink[];
};

export type TicketEmailResources = {
  client: TicketResourceGroup;
  ours: TicketResourceGroup;
  unverified: TicketResourceFile[];
};
