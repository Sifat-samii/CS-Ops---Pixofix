export function gmailErrorStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") {
    return null;
  }
  const candidate = error as {
    code?: unknown;
    response?: { status?: unknown; data?: unknown };
  };
  const status = candidate.code ?? candidate.response?.status;
  return typeof status === "number" ? status : Number(status) || null;
}

export function isMissingGmailMessage(error: unknown): boolean {
  return gmailErrorStatus(error) === 404;
}

function errorText(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (!error || typeof error !== "object") {
    return "";
  }
  const candidate = error as { response?: { data?: unknown } };
  const data = candidate.response?.data;
  if (typeof data === "string") {
    return data;
  }
  if (data && typeof data === "object") {
    try {
      return JSON.stringify(data);
    } catch {
      return "";
    }
  }
  return "";
}

export function safeErrorCategory(error: unknown): string {
  const text = errorText(error);
  if (/invalid_grant/i.test(text)) {
    return "InvalidGrant";
  }
  const status = gmailErrorStatus(error);
  if (status === 401 || status === 403) {
    return `GmailHttp${status}`;
  }
  if (error instanceof Error && error.name && error.name !== "Error") {
    return error.name.slice(0, 120);
  }
  return status ? `GmailHttp${status}` : "UnknownError";
}

export function isMailboxAuthError(error: unknown): boolean {
  const category = safeErrorCategory(error);
  return category === "InvalidGrant" || category === "GmailHttp401";
}
