import { site } from "@/content/site";
import snapshot from "@/content/feeds.snapshot.json";
import type { Feeds } from "@/content/types";
import { parseSubstackFeed, parseYouTubeFeed } from "./parse";

export const FEED_TAGS = { youtube: "feed:youtube", substack: "feed:substack" } as const;
const TIMEOUT_MS = 6000;

export function youtubeFeedUrl(channelId = site.feeds.youtubeChannelId) {
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;
}

export function substackFeedUrl(host = site.feeds.substackHost) {
  return `https://${host}/feed`;
}

/**
 * Fetch one feed through Next's data cache: revalidated hourly, tagged so
 * POST /api/revalidate can refresh it, and cut off after 6 s so a slow feed
 * can never hold up a page regeneration. Returns null on any failure; the
 * caller falls back to the last good data.
 */
export async function fetchFeedText(url: string, tag: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      next: { revalidate: 3600, tags: [tag] },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: "application/atom+xml, application/rss+xml, application/xml, text/xml" },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

const snap = snapshot as Feeds;

/**
 * Both feeds, with the build-time snapshot as the fallback for each one
 * independently. If a feed fails at runtime, ISR keeps the last good page
 * (the page render itself does not throw).
 */
export async function getFeeds(): Promise<Feeds> {
  if (process.env.RH_TEST === "1" || process.env.NODE_ENV === "test") return snap;

  const [yt, ss] = await Promise.all([
    site.feeds.youtubeChannelId
      ? fetchFeedText(youtubeFeedUrl(), FEED_TAGS.youtube)
      : Promise.resolve(null),
    site.feeds.substackHost
      ? fetchFeedText(substackFeedUrl(), FEED_TAGS.substack)
      : Promise.resolve(null),
  ]);

  const videos = yt ? safe(() => parseYouTubeFeed(yt)) : null;
  const essays = ss ? safe(() => parseSubstackFeed(ss)) : null;

  return {
    videos: videos && videos.length ? videos : snap.videos,
    essays: essays && essays.length ? essays : snap.essays,
    fetchedAt: new Date().toISOString(),
  };
}

function safe<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}
