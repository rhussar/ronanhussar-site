import { revalidatePath, revalidateTag } from "next/cache";
import { FEED_TAGS } from "@/lib/feeds";

/**
 * POST /api/revalidate with `Authorization: Bearer $REVALIDATE_SECRET`.
 * Body (optional): { "tags": ["feed:youtube"] }. Marks the feeds stale with
 * the "max" profile so the next visit serves the last good page while the
 * feeds refresh in the background.
 */
export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || auth !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });

  let tags: string[] = Object.values(FEED_TAGS);
  try {
    const body = (await req.json()) as { tags?: unknown };
    if (Array.isArray(body.tags)) {
      const allowed = new Set<string>(Object.values(FEED_TAGS));
      tags = body.tags.filter((t): t is string => typeof t === "string" && allowed.has(t));
    }
  } catch {
    /* no body */
  }
  for (const tag of tags) revalidateTag(tag, "max");
  revalidatePath("/");
  return Response.json({ revalidated: true, tags, at: new Date().toISOString() });
}
