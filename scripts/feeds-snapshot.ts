/**
 * npm run feeds:snapshot
 *
 * Fetches both feeds once and writes src/content/feeds.snapshot.json, the
 * build-time fallback used when a feed fails during the build (and by
 * tests). Commit the result.
 */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { site } from "../src/content/site";
import { parseSubstackFeed, parseYouTubeFeed } from "../src/lib/feeds/parse";

const OUT = join(process.cwd(), "src/content/feeds.snapshot.json");

async function get(url: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.text();
}

async function main() {
  const videos = site.feeds.youtubeChannelId
    ? parseYouTubeFeed(await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${site.feeds.youtubeChannelId}`))
    : [];
  const essays = site.feeds.substackHost ? parseSubstackFeed(await get(`https://${site.feeds.substackHost}/feed`)).slice(0, 12) : [];
  const snapshot = { videos: videos.slice(0, 12), essays, fetchedAt: new Date().toISOString() };
  await writeFile(OUT, `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(`videos: ${snapshot.videos.length}, essays: ${snapshot.essays.length}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
