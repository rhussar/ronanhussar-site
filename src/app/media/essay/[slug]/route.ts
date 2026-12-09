import sharp from "sharp";
import { site } from "@/content/site";
import { fetchFeedText, FEED_TAGS, substackFeedUrl } from "@/lib/feeds";
import { substackImageMap } from "@/lib/feeds/parse";

/** Same-origin WebP for a Substack essay's cover image, by slug. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!/^[\w-]{1,120}$/.test(slug) || !site.feeds.substackHost) return new Response("Bad slug", { status: 400 });
  const xml = await fetchFeedText(substackFeedUrl(), FEED_TAGS.substack);
  if (!xml) return new Response("Feed unavailable", { status: 503 });
  const url = substackImageMap(xml)[slug];
  if (!url) return new Response("Not found", { status: 404 });
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return new Response("Bad image", { status: 502 });
  }
  if (!/substackcdn\.com$|substack\.com$/.test(host)) return new Response("Not allowed", { status: 403 });

  const res = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(6000) }).catch(() => null);
  if (!res?.ok) return new Response("Upstream", { status: 502 });
  const out = await sharp(Buffer.from(await res.arrayBuffer()))
    .resize(1280, 720, { fit: "cover" })
    .webp({ quality: 78 })
    .toBuffer();
  return new Response(new Uint8Array(out), {
    headers: {
      "content-type": "image/webp",
      "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}
