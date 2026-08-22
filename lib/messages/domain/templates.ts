import { MESSAGES_ERRORS } from "./errors";

const TEMPLATE_TITLE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function normalizeTemplateTitle(raw: string): string {
  const normalized = raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  if (normalized.length < 2) {
    throw new Error(MESSAGES_ERRORS.TEMPLATE_TITLE_REQUIRED);
  }
  if (normalized.length > 40 || !TEMPLATE_TITLE_PATTERN.test(normalized)) {
    throw new Error(MESSAGES_ERRORS.INVALID_NAME);
  }
  return normalized;
}

export function trimTemplateBody(raw: string): string {
  const body = raw.trim();
  if (body.length === 0) {
    throw new Error(MESSAGES_ERRORS.TEMPLATE_BODY_REQUIRED);
  }
  return body;
}

export type ChannelTemplateOption = {
  id: string;
  title: string;
  body: string;
};

export function matchChannelTemplates(
  body: string,
  templates: ChannelTemplateOption[],
): ChannelTemplateOption[] {
  if (templates.length === 0) {
    return [];
  }
  const trimmed = body.trimStart();
  const slashMatch = /^\/([\w-]*)$/.exec(trimmed);
  if (slashMatch) {
    const query = slashMatch[1].toLowerCase();
    return templates.filter((template) =>
      query.length === 0
        ? true
        : template.title.toLowerCase().startsWith(query),
    );
  }
  if (trimmed.length === 0 || trimmed.includes("\n")) {
    return [];
  }
  const query = trimmed.toLowerCase();
  return templates.filter((template) => template.title.toLowerCase().startsWith(query));
}
