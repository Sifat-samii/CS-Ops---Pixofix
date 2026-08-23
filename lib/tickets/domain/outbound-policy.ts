export const HUMAN_ONLY_CLIENT_EMAIL_POLICY =
  "Outbound email to customers requires a signed-in actor and explicit Send.";

export function assertHumanInitiatedClientReply(input: {
  actorId: string;
  ticketId: string;
}): void {
  if (!input.actorId.trim()) {
    throw new Error("A signed-in actor is required to send a client reply.");
  }
  if (!input.ticketId.trim()) {
    throw new Error("A ticket id is required to send a client reply.");
  }
}
