import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrivalStage } from "@/components/arrival-stage";
import { WallLabel } from "@/components/wall-label";
import { Picture } from "@/components/picture";
import { getFeeds } from "@/lib/feeds";
import { ROOM_NAMES, getWork, getWorks, photoFor, photoManifest, site } from "@/lib/content";

export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
  return getWorks().map((w) => ({ id: w.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const work = getWork(id);
  if (!work) return {};
  const description = work.label.length > 160 ? `${work.label.slice(0, 157)}…` : work.label;
  return {
    title: work.title,
    description,
    alternates: { canonical: `/w/${work.id}` },
    openGraph: { title: work.title, description, url: `/w/${work.id}`, type: "article" },
  };
}

export default async function WorkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const work = getWork(id);
  if (!work) notFound();
  const feeds = await getFeeds();
  const photo = photoFor(work);
  return (
    <ArrivalStage
      deepLink={work.id}
      data={{
        works: site.works,
        discoveries: site.discoveries,
        books: site.books,
        channels: site.channels,
        about: site.about,
        feeds,
        photos: photoManifest,
        profile: site.profile,
      }}
    >
      <div className="entrance">
        <section className="entrance-section">
        <WallLabel as="main" id="work" kicker={ROOM_NAMES[work.room]} title={work.title} meta={[work.date, work.medium].filter(Boolean).join(" · ")}>
          {photo ? <Picture entry={photo} alt={work.alt ?? work.title} sizes="(min-width: 720px) 520px, 100vw" /> : null}
          {work.label.split(/\n\n+/).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          {work.href ? (
            <p>
              <a href={work.href} rel="noopener">Open {new URL(work.href).hostname.replace(/^www\./, "")}</a>
            </p>
          ) : null}
          <p className="crumbs">
            <Link href="/">Walk in</Link> · <Link href="/catalogue">Catalogue</Link>
          </p>
        </WallLabel>
        </section>
      </div>
    </ArrivalStage>
  );
}
