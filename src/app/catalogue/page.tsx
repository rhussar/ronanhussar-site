import type { Metadata } from "next";
import Link from "next/link";
import { ROOM_NAMES, ROOM_ORDER, getWorksByRoom, site } from "@/lib/content";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Catalogue",
  description: `Everything on view at ${site.profile.name}'s pavilion, room by room.`,
  alternates: { canonical: "/catalogue" },
};

export default function Catalogue() {
  const byRoom = getWorksByRoom();
  return (
    <main className="page">
      <p className="crumbs">
        <Link href="/">Walk in</Link>
      </p>
      <h1>Catalogue</h1>
      <p>Everything on view, room by room. Each entry has its own page.</p>
      {ROOM_ORDER.map((room) => {
        const works = byRoom.get(room) ?? [];
        if (works.length === 0) return null;
        return (
          <section key={room} aria-labelledby={`room-${room}`}>
            <h2 id={`room-${room}`}>{ROOM_NAMES[room]}</h2>
            <ul className="catalogue">
              {works.map((w) => (
                <li key={w.id}>
                  <Link href={`/w/${w.id}`}>
                    <div className="title">{w.title}</div>
                    <div className="meta">{[w.date, w.medium].filter(Boolean).join(" · ")}</div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <h2>Channels</h2>
      <ul className="catalogue">
        {site.channels.map((c) => (
          <li key={c.id}>
            <a href={c.url} rel="me noopener">
              <div className="title">{c.label}</div>
              <div className="meta">{c.handle}</div>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
