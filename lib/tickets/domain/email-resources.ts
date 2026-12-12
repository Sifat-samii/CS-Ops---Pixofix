import { parseFragment, type DefaultTreeAdapterMap } from "parse5";

import { stripQuotedHistory } from "./email-body";
import type { EmailAttachmentMetadata, EmailResourceKind } from "./email-resource-types";
import { parseReplySignature } from "./reply-signature";

type Node = DefaultTreeAdapterMap["node"];
type Element = DefaultTreeAdapterMap["element"];
type Region = "body" | "decoration" | "quote";
type Link = { url: string; title: string; host: string };
type ImageRef = { src: string; name: string; position: number; region: Region; tracking: boolean };

export type EmailResourceAnalysis = {
  links: Link[];
  bodyText: string;
  bodyContentIds: string[];
  decorativeContentIds: string[];
  bodyImageNames: string[];
  decorativeImageNames: string[];
};

const BLOCKS = new Set(["p", "div", "br", "tr", "li", "section", "table", "hr", "h1", "h2", "h3"]);
const SKIP = new Set(["script", "style", "head", "template", "noscript"]);
const CLOSING = /^(?:best(?: regards)?|kind regards|warm regards|regards|thanks|thank you|many thanks|cheers|sincerely)[,!\s]*$/i;

export function normalizeContentId(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/^cid:/i, "").replace(/^<|>$/g, "").toLowerCase();
}

function safeUrl(raw: string): string | null {
  let value = raw.trim();
  if (/^www\./i.test(value)) value = `https://${value}`;
  try {
    const parsed = new URL(value);
    return (parsed.protocol === "https:" || parsed.protocol === "http:") && !parsed.username && !parsed.password ? parsed.href : null;
  } catch { return null; }
}

function urlsIn(text: string): string[] {
  return (text.match(/(?:https?:\/\/|www\.)[^\s<>"']+/gi) ?? []).map((raw) => {
    // Prose punctuation is ambiguous inside access tokens and fragments. Preserve it.
    if (/[?#]/.test(raw)) return raw;
    let value = raw.replace(/[.,;!]+$/g, "");
    while (value.endsWith(")") && (value.match(/\)/g)?.length ?? 0) > (value.match(/\(/g)?.length ?? 0)) value = value.slice(0, -1);
    return value;
  });
}

function isSocialUrl(value: string): boolean {
  try { return /(?:^|\.)(?:facebook|linkedin|instagram|twitter|x|youtube)\.com$/i.test(new URL(value).hostname); }
  catch { return false; }
}

function containsImage(node: Node): boolean {
  return ("tagName" in node && node.tagName === "img") || ("childNodes" in node && node.childNodes.some(containsImage));
}

function signatureStart(text: string): number {
  const parsed = parseReplySignature(text);
  if (parsed) return parsed.message.length;
  const lines = text.split("\n");
  let offset = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!.trim();
    if (/^--\s*$/.test(line) || /^sent from my (?:iphone|ipad|android)/i.test(line)) return offset;
    if (CLOSING.test(line)) {
      const rest = lines.slice(i + 1).join("\n");
      // A polite closing alone is not proof that useful content has ended.
      if (/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(rest) || /(?:\b(?:tel|phone|mobile|fax)\s*:|\+\d[\d ()-]{7,})/i.test(rest)) return offset;
    }
    offset += lines[i]!.length + 1;
  }
  return text.length;
}

function attrs(node: Element): Record<string, string> {
  return Object.fromEntries(node.attrs.map((attr) => [attr.name.toLowerCase(), attr.value]));
}

function textOf(node: Node): string {
  if ("value" in node && node.nodeName === "#text") return node.value;
  return "childNodes" in node ? node.childNodes.map(textOf).join(" ").replace(/\s+/g, " ").trim() : "";
}

function regionFor(node: Element, inherited: Region): Region {
  if (inherited !== "body") return inherited;
  const a = attrs(node);
  const markers = `${a.id ?? ""} ${a.class ?? ""} ${a["data-smartmail"] ?? ""}`;
  if (/gmail_quote|yahoo_quoted|moz-cite-prefix|divRplyFwdMsg/i.test(markers) || (node.tagName === "blockquote" && (a.type === "cite" || !a.type))) return "quote";
  if (/gmail_signature|moz-signature|(?:^|\s)signature(?:\s|$)|email-signature|email_signature|applemailsignature/i.test(markers) || node.tagName === "footer") return "decoration";
  return "body";
}

function imageName(src: string, alt: string): string {
  const cidName = normalizeContentId(src).split("@")[0] ?? "";
  if (/\.(?:png|jpe?g|gif|webp|bmp)$/i.test(cidName)) return cidName.toLowerCase();
  if (/\.(?:png|jpe?g|gif|webp|bmp)$/i.test(alt.trim())) return alt.trim().toLowerCase();
  try { return decodeURIComponent(new URL(src).pathname.split("/").at(-1) ?? "").toLowerCase(); } catch { return ""; }
}

/** Parses inert HTML on the server. It never executes HTML or loads its URLs. */
export function analyzeEmailResources(input: {
  textBody: string;
  htmlBody?: string | null;
  direction?: "INBOUND" | "OUTBOUND" | "INTERNAL";
}): EmailResourceAnalysis {
  const rawPlain = stripQuotedHistory(input.textBody);
  const plain = rawPlain.slice(0, signatureStart(rawPlain));
  let htmlText = "";
  const htmlLinks: Array<{ raw: string; title: string; position: number; region: Region }> = [];
  const images: ImageRef[] = [];
  const excludedUrls = new Set<string>();

  function walk(node: Node, inherited: Region) {
    if (node.nodeName === "#text" && "value" in node) {
      if (inherited === "body") htmlText += node.value;
      return;
    }
    if (!("tagName" in node)) {
      if ("childNodes" in node) node.childNodes.forEach((child) => walk(child, inherited));
      return;
    }
    if (SKIP.has(node.tagName)) return;
    const a = attrs(node);
    let region = regionFor(node, inherited);
    if (node.tagName === "a" && isSocialUrl(a.href ?? "") && !textOf(node) && containsImage(node)) region = "decoration";
    if (BLOCKS.has(node.tagName) && region === "body") htmlText += "\n";
    if (node.tagName === "hr" && region === "body") htmlText += "_________\n";
    if (node.tagName === "a" && a.href) {
      htmlLinks.push({ raw: a.href, title: textOf(node), position: htmlText.length, region });
    }
    if (node.tagName === "img" && a.src) {
      const width = Number(a.width ?? a.style?.match(/(?:^|;)\s*width\s*:\s*(\d+)px/i)?.[1]);
      const height = Number(a.height ?? a.style?.match(/(?:^|;)\s*height\s*:\s*(\d+)px/i)?.[1]);
      const tracking = (width > 0 && width <= 2 && height > 0 && height <= 2) || /display\s*:\s*none|visibility\s*:\s*hidden/i.test(a.style ?? "");
      const socialImage = node.parentNode && "tagName" in node.parentNode && node.parentNode.tagName === "a" && isSocialUrl(attrs(node.parentNode).href ?? "");
      images.push({ src: a.src, name: imageName(a.src, a.alt ?? ""), position: htmlText.length, region: tracking || socialImage ? "decoration" : region, tracking });
      if (!/^cid:/i.test(a.src) && !tracking) htmlLinks.push({ raw: a.src, title: a.alt || "Image reference", position: htmlText.length, region: socialImage ? "decoration" : region });
      if (region === "body") htmlText += "\n";
    }
    let childRegion = region;
    for (const child of node.childNodes) {
      if ("tagName" in child && /divRplyFwdMsg/i.test(attrs(child).id ?? "")) childRegion = "quote";
      walk(child, childRegion);
    }
    if (BLOCKS.has(node.tagName) && region === "body") htmlText += "\n";
  }
  if (input.htmlBody) walk(parseFragment(input.htmlBody), "body");
  const visibleHtml = stripQuotedHistory(htmlText);
  const quoteEnd = htmlText.slice(visibleHtml.length).trim() ? visibleHtml.length : htmlText.length;
  const htmlEnd = Math.min(quoteEnd, signatureStart(htmlText.slice(0, quoteEnd)));
  const links = new Map<string, Link>();
  function addLink(raw: string, title?: string) {
    const url = safeUrl(raw);
    if (!url) return;
    const host = new URL(url).hostname;
    const previous = links.get(url);
    const label = title?.replace(/\s+/g, " ").trim();
    if (!previous || (label && previous.title === previous.url)) links.set(url, { url, title: label || url, host });
  }
  for (const link of htmlLinks) {
    if (link.region !== "body" || link.position >= htmlEnd) {
      const url = safeUrl(link.raw);
      if (url) excludedUrls.add(url);
    } else addLink(link.raw, link.title);
  }
  for (const raw of urlsIn(visibleHtml.slice(0, htmlEnd))) addLink(raw);
  for (const raw of urlsIn(plain)) {
    const url = safeUrl(raw);
    if (url && (!excludedUrls.has(url) || links.has(url))) addLink(url);
  }

  const analysis: EmailResourceAnalysis = { links: [...links.values()], bodyText: plain, bodyContentIds: [], decorativeContentIds: [], bodyImageNames: [], decorativeImageNames: [] };
  for (const image of images) {
    const body = image.region === "body" && image.position < htmlEnd;
    if (/^cid:/i.test(image.src)) (body ? analysis.bodyContentIds : analysis.decorativeContentIds).push(normalizeContentId(image.src));
    if (image.name) (body ? analysis.bodyImageNames : analysis.decorativeImageNames).push(image.name);
  }
  return analysis;
}

export function classifyEmailAttachment(metadata: EmailAttachmentMetadata, analysis: EmailResourceAnalysis): EmailResourceKind {
  if (!metadata.mimeType.toLowerCase().startsWith("image/")) return "FILE";
  const cid = normalizeContentId(metadata.contentId);
  const name = metadata.fileName.toLowerCase();
  if (cid && analysis.bodyContentIds.includes(cid)) return "BODY_IMAGE";
  if (cid && analysis.decorativeContentIds.includes(cid)) return "DECORATIVE";
  if (metadata.contentDisposition?.split(";")[0]?.trim().toLowerCase() === "attachment") return "FILE";
  if (metadata.emailResourceKind === "FILE") return "FILE";
  if (!cid && analysis.bodyImageNames.includes(name)) return "BODY_IMAGE";
  if (!cid && analysis.decorativeImageNames.includes(name)) return "DECORATIVE";
  if (metadata.emailResourceKind === "DECORATIVE") return "DECORATIVE";
  if (metadata.emailResourceKind === "BODY_IMAGE") return metadata.emailResourceKind;
  return "UNKNOWN";
}
