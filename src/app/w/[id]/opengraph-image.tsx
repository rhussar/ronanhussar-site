import { ImageResponse } from "next/og";
import { ROOM_NAMES, getWork } from "@/lib/content";
import { ogCard } from "@/lib/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export async function generateImageMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const work = getWork(id);
  return [{ id: "og", alt: work ? `${work.title} — ${ROOM_NAMES[work.room]}` : "Not on view", size, contentType }];
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const work = getWork(id);
  return new ImageResponse(
    ogCard({
      kicker: work ? ROOM_NAMES[work.room] : "Not on view",
      title: work?.title ?? "Not on view",
      meta: work ? [work.date, work.medium].filter(Boolean).join(" · ") : undefined,
      body: work?.label,
    }),
    { ...size },
  );
}
