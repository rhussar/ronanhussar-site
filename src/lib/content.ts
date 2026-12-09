import { site } from "@/content/site";
import photos from "@/content/photos.generated.json";
import type {
  Channel,
  ChannelId,
  FeedItem,
  Feeds,
  PhotoManifest,
  RoomId,
  Work,
} from "@/content/types";

export { site };

export const photoManifest = photos as PhotoManifest;

export const ROOM_NAMES: Record<RoomId, string> = {
  living: "Living room",
  courtyard: "Courtyard",
  portico: "Entry portico",
  reading: "Reading room",
  athletics: "Athletics",
  screening: "Screening room",
  workshop: "Workshop",
  deck: "Sea terrace",
  outside: "Outside",
};

/** Order rooms appear in the catalogue and the tour. */
export const ROOM_ORDER: RoomId[] = [
  "outside",
  "portico",
  "courtyard",
  "living",
  "reading",
  "athletics",
  "screening",
  "workshop",
  "deck",
];

export function getWorks(): Work[] {
  return site.works;
}

export function getWork(id: string): Work | undefined {
  return site.works.find((w) => w.id === id);
}

export function getWorksByRoom(): Map<RoomId, Work[]> {
  const map = new Map<RoomId, Work[]>();
  for (const room of ROOM_ORDER) map.set(room, []);
  for (const w of site.works) map.get(w.room)!.push(w);
  return map;
}

export function getChannel(id: ChannelId): Channel {
  const c = site.channels.find((c) => c.id === id);
  if (!c) throw new Error(`Unknown channel ${id}`);
  return c;
}

export function primaryChannel(): Channel {
  return site.channels.find((c) => c.primary) ?? site.channels[0]!;
}

/**
 * The host the site is served from. In Vercel's Domains settings
 * ronanhussar.com is the production domain; www.ronanhussar.com 308s to it
 * and ronanhussar.vercel.app serves the same build. Change this if the
 * primary domain in Vercel ever changes.
 */
const CANONICAL_ORIGIN = "https://ronanhussar.com";

/**
 * Absolute site origin, for canonical links, the sitemap, robots, JSON-LD and
 * link previews. Every Vercel deployment (production and preview) uses the
 * canonical host, never its own URL. Pinned rather than read from
 * VERCEL_PROJECT_PRODUCTION_URL, which is simply the shortest custom domain,
 * whichever way the redirect between the two hosts points.
 */
export function siteUrl(): URL {
  const host =
    process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL ? CANONICAL_ORIGIN : "http://localhost:3000");
  return new URL(host);
}

export function workUrl(id: string): string {
  return new URL(`/w/${id}`, siteUrl()).toString();
}

/** The newest video that isn't a Short. */
export function latestVideo(feeds: Feeds): FeedItem | undefined {
  return feeds.videos.find((v) => !v.isShort);
}

/**
 * The channel's uploads playlist, so a video playing on the screen can run
 * on to the next one; undefined until the channel id is set.
 */
export function uploadsPlaylistId(): string | undefined {
  const id = site.feeds.youtubeChannelId;
  return id.startsWith("UC") ? `UU${id.slice(2)}` : undefined;
}

export function latestEssay(feeds: Feeds): FeedItem | undefined {
  return feeds.essays[0];
}

/** Recent long-form videos for the screening room (6). */
export function recentVideos(feeds: Feeds, n = 6): FeedItem[] {
  return feeds.videos.filter((v) => !v.isShort).slice(0, n);
}

export function recentEssays(feeds: Feeds, n = 6): FeedItem[] {
  return feeds.essays.slice(0, n);
}

/** JSON-LD for the root layout: Person with sameAs for all channels + WebSite. */
export function jsonLd() {
  const origin = siteUrl().toString();
  const person = {
    "@type": "Person",
    "@id": `${origin}#person`,
    name: site.profile.name,
    url: origin,
    description: site.profile.remember,
    sameAs: site.channels.filter((c) => c.id !== "calendar" && c.id !== "leland").map((c) => c.url),
    ...(site.profile.email ? { email: site.profile.email } : {}),
  };
  const website = {
    "@type": "WebSite",
    "@id": `${origin}#website`,
    url: origin,
    name: site.profile.name,
    publisher: { "@id": `${origin}#person` },
  };
  return { "@context": "https://schema.org", "@graph": [person, website] };
}

export function photoFor(work: Work) {
  if (!work.photo) return undefined;
  return photoManifest[work.photo];
}

/** Public path of a processed photo at a given HTML size and format. */
export function photoSrc(hash: string, size: number, ext: "avif" | "webp") {
  return `/photos/${hash}-${size}.${ext}`;
}

/** Public path of a KTX2 wall texture. */
export function photoKtx2(hash: string, size: number) {
  return `/photos/${hash}-${size}.ktx2`;
}
