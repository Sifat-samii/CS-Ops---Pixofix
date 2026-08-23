export type TemplateMergeContext = {
  ticketNumber: string;
  customerFirstName: string;
  projectReference: string | null;
  clientDue: string | null;
};

export function renderTemplate(body: string, context: TemplateMergeContext): string {
  return body
    .replaceAll("{ticketNumber}", context.ticketNumber)
    .replaceAll("{customerFirstName}", context.customerFirstName)
    .replaceAll("{projectReference}", context.projectReference ?? "")
    .replaceAll("{clientDue}", context.clientDue ?? "");
}

export function customerFirstName(input: {
  customerName: string | null | undefined;
  customerEmail: string;
}): string {
  const fromName = input.customerName?.trim().split(/\s+/)[0];
  if (fromName) {
    return fromName;
  }
  const local = input.customerEmail.split("@")[0]?.split(/[._-]/)[0];
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : "there";
}
