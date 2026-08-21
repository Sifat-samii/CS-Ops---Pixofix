export function isMailboxOutbound(
  fromAddress: string,
  mailboxAddress: string,
): boolean {
  return fromAddress.trim().toLowerCase() === mailboxAddress.trim().toLowerCase();
}
