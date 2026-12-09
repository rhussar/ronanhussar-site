import type { PhotoManifestEntry } from "@/content/types";
import { photoSrc } from "@/lib/content";

/** `<picture>` for a processed photo: AVIF then WebP at 640/1280/2048. */
export function Picture({
  entry,
  alt,
  sizes = "100vw",
  priority = false,
  className,
}: {
  entry: PhotoManifestEntry;
  alt: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
}) {
  const srcset = (ext: "avif" | "webp") => entry.sizes.map((s) => `${photoSrc(entry.hash, s, ext)} ${s}w`).join(", ");
  const largest = entry.sizes[entry.sizes.length - 1] ?? 1280;
  return (
    <picture className={className}>
      <source type="image/avif" srcSet={srcset("avif")} sizes={sizes} />
      <source type="image/webp" srcSet={srcset("webp")} sizes={sizes} />
      <img
        src={photoSrc(entry.hash, largest, "webp")}
        alt={alt}
        width={entry.width}
        height={entry.height}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={priority ? "high" : undefined}
        style={{ backgroundColor: entry.color, width: "100%", height: "auto", display: "block" }}
      />
    </picture>
  );
}
