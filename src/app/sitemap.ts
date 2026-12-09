import type { MetadataRoute } from "next";
import { getWorks, siteUrl } from "@/lib/content";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteUrl();
  const now = new Date();
  return [
    { url: new URL("/", origin).toString(), lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: new URL("/catalogue", origin).toString(), lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    ...getWorks().map((w) => ({
      url: new URL(`/w/${w.id}`, origin).toString(),
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
