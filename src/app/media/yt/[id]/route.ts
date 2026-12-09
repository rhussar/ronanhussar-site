import sharp from "sharp";
import { getFeeds } from "@/lib/feeds";

/**
 * Same-origin 16:9 WebP thumbnails for allowlisted video ids (only ids that
 * appear in the current feed or the snapshot), cached on the CDN.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[\w-]{6,20}$/.test(id)) return new Response("Bad id", { status: 400 });
  const feeds = await getFeeds();
  if (!feeds.videos.some((v) => v.id === id)) return new Response("Not allowed", { status: 404 });

  let src: ArrayBuffer | null = null;
  for (const name of ["maxresdefault", "sddefault", "hqdefault"]) {
    const res = await fetch(`https://i.ytimg.com/vi/${id}/${name}.jpg`, {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(6000),
    }).catch(() => null);
    if (res?.ok) {
      src = await res.arrayBuffer();
      break;
    }
  }
  if (!src) return new Response("Upstream", { status: 502 });

  const out = await sharp(Buffer.from(src))
    .resize(1280, 720, { fit: "cover", position: "centre" })
    .webp({ quality: 78 })
    .toBuffer();
  return new Response(new Uint8Array(out), {
    headers: {
      "content-type": "image/webp",
      "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}
