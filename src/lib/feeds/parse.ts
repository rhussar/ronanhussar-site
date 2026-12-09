import { XMLParser } from "fast-xml-parser";
import type { FeedItem } from "@/content/types";

/**
 * Pure parsers for the two feeds. They take XML text and return FeedItems, so
 * they can be unit-tested against saved samples with no network.
 */

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  // Keep <entry> and <item> as arrays even when there is only one.
  isArray: (name) => name === "entry" || name === "item" || name === "link",
  processEntities: true,
});

function text(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  if (typeof v === "object" && "#text" in (v as object)) {
    return String((v as { "#text": unknown })["#text"] ?? "");
  }
  return String(v);
}

const SHORT_RE = /(^|\s|#)shorts?(\s|$|#)/i;

/** True when the title, description or URL mark the video as a Short. */
export function isShortVideo(input: {
  title: string;
  url: string;
  description?: string;
}): boolean {
  if (/\/shorts\//.test(input.url)) return true;
  if (SHORT_RE.test(input.title)) return true;
  if (input.description && /#shorts?\b/i.test(input.description)) return true;
  return false;
}

/** Turn any youtube.com / youtu.be URL into the canonical watch URL. */
export function canonicalVideoUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}

export function parseYouTubeFeed(xml: string): FeedItem[] {
  const doc = parser.parse(xml);
  const feed = doc?.feed;
  if (!feed) return [];
  const entries: unknown[] = Array.isArray(feed.entry) ? feed.entry : [];
  const items: FeedItem[] = [];
  for (const raw of entries) {
    const e = raw as Record<string, unknown>;
    const id = text(e["yt:videoId"]);
    if (!/^[\w-]{6,}$/.test(id)) continue;
    const title = text(e["title"]).trim();
    const links = (e["link"] as Array<Record<string, string>> | undefined) ?? [];
    const href = links.find((l) => l["@_rel"] === "alternate")?.["@_href"] ?? "";
    const group = e["media:group"] as Record<string, unknown> | undefined;
    const description = text(group?.["media:description"]);
    const published = new Date(text(e["published"])).toISOString();
    const isShort = isShortVideo({ title, url: href, description });
    items.push({
      id,
      title,
      url: canonicalVideoUrl(id),
      published,
      thumbnail: `/media/yt/${id}`,
      isShort,
      ...(description.trim() ? { description: description.trim().split(/\n\s*\n/)[0]!.replace(/\s+/g, " ").slice(0, 280) } : {}),
    });
  }
  return items.sort((a, b) => b.published.localeCompare(a.published));
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80);
}

function stripHtml(s: string): string {
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseSubstackFeed(xml: string): FeedItem[] {
  const doc = parser.parse(xml);
  const channel = doc?.rss?.channel;
  if (!channel) return [];
  const entries: unknown[] = Array.isArray(channel.item) ? channel.item : [];
  const items: FeedItem[] = [];
  for (const raw of entries) {
    const e = raw as Record<string, unknown>;
    const title = text(e["title"]).trim();
    const linkField = e["link"];
    const url = Array.isArray(linkField) ? text(linkField[0]) : text(linkField);
    if (!title || !url) continue;
    // Substack links are https://host/p/slug; keep the slug for /media/essay.
    const slugMatch = /\/p\/([^/?#]+)/.exec(url);
    const id = slugMatch?.[1] ?? slugify(title);
    const pub = text(e["pubDate"]);
    const published = pub ? new Date(pub).toISOString() : new Date(0).toISOString();
    const enclosure = e["enclosure"] as Record<string, string> | undefined;
    const summary = stripHtml(text(e["description"])).slice(0, 200);
    items.push({
      id,
      title,
      url,
      published,
      thumbnail: enclosure?.["@_url"] ? `/media/essay/${id}` : undefined,
      summary,
    });
  }
  return items.sort((a, b) => b.published.localeCompare(a.published));
}

/** Raw enclosure image URLs by essay slug, for the /media/essay route. */
export function substackImageMap(xml: string): Record<string, string> {
  const doc = parser.parse(xml);
  const channel = doc?.rss?.channel;
  const out: Record<string, string> = {};
  if (!channel) return out;
  const entries: unknown[] = Array.isArray(channel.item) ? channel.item : [];
  for (const raw of entries) {
    const e = raw as Record<string, unknown>;
    const linkField = e["link"];
    const url = Array.isArray(linkField) ? text(linkField[0]) : text(linkField);
    const slug = /\/p\/([^/?#]+)/.exec(url)?.[1];
    const enclosure = e["enclosure"] as Record<string, string> | undefined;
    if (slug && enclosure?.["@_url"]) out[slug] = enclosure["@_url"];
  }
  return out;
}
