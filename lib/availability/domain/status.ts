export type AvailabilityStatus = "ONLINE" | "BUSY" | "ON_BREAK";

export type OnlineAssigneeCandidate = {
  userId: string;
  name: string;
  openCount: number;
  onlineSince: Date;
};

export const AVAILABILITY_LABELS: Record<AvailabilityStatus, string> = {
  ONLINE: "Online",
  BUSY: "Busy",
  ON_BREAK: "On Break",
};
