export function formatTicketNumber(sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new Error("Ticket sequence must be a positive integer");
  }
  return `PXC-${String(sequence).padStart(6, "0")}`;
}
