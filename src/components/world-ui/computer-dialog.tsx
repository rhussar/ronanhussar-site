"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useWorld, worldStore } from "@/lib/store";
import { slotById } from "@/world/layout";
import type { WorldData } from "@/world/engine";

/**
 * The workshop computer, opened by tapping the desk: a small desktop with
 * one icon per project. An icon opens the project's site in a window (an
 * iframe, with an "open" link for sites that refuse to be framed). Escape or
 * a tap outside the screen closes it, as with every other overlay.
 */
export function ComputerDialog({ data }: { data: WorldData }) {
  const overlay = useWorld((s) => s.overlay);
  const selected = useWorld((s) => s.selectedWorkId);
  const room = useWorld((s) => s.room);
  const ref = useRef<HTMLDialogElement>(null);
  const open = overlay === "computer";
  // The project works on "app" slots, one icon each.
  const apps = useMemo<App[]>(
    () =>
      data.works
        .filter((w) => slotById(w.slot)?.kind === "app")
        .sort((a, b) => a.slot.localeCompare(b.slot))
        .map((w) => ({ id: w.id, title: w.title, label: w.label, medium: w.medium, href: w.href, embed: w.embed, preview: w.preview, page: `/w/${w.id}` })),
    [data.works],
  );
  const [appId, setAppId] = useState<string | null>(null);
  const app = apps.find((a) => a.id === appId) ?? null;
  // The sites start loading as soon as the visitor is in the workshop (or the
  // desktop opens), hidden, so an app's window is ready the moment it is
  // tapped rather than a blank pane while the site fetches.
  const [warm, setWarm] = useState(false);
  if (!warm && (room === "workshop" || open)) setWarm(true);
  const framed = apps.filter((a) => a.href && a.embed !== false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      // A work asked for by id (a deep link, the tour) opens on its app.
      setAppId(selected && apps.some((a) => a.id === selected) ? selected : null);
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open, selected, apps]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClose = () => {
      if (worldStore.getState().overlay === "computer") worldStore.setState({ overlay: null, selectedWorkId: null });
    };
    d.addEventListener("close", onClose);
    return () => d.removeEventListener("close", onClose);
  }, []);

  return (
    <dialog
      ref={ref}
      className="panel computer"
      aria-label="Ronan's computer"
      data-testid="computer-dialog"
      onClick={(e) => {
        // A tap on the backdrop lands on the dialog element itself.
        if (e.target === ref.current) ref.current?.close();
      }}
    >
      <div className="screen" data-app={app?.id ?? ""}>
        <div className="menubar" aria-hidden="true">
          <span className="apple">◎</span>
          <span className="app-name">{app ? app.title : "Finder"}</span>
          <span className="clock">{open ? <Clock /> : null}</span>
        </div>
        {/* The window stays mounted so the framed sites keep loading (and stay
            loaded) while the visitor is on the desktop; it is hidden, not
            unmounted, when no app is open. */}
        <div className="window" role="region" aria-label={app?.title ?? "Window"} hidden={!app}>
          <div className="titlebar">
            <span className="lights" aria-hidden="true">
              <button type="button" className="light close" aria-label="Back to the desktop" onClick={() => setAppId(null)} />
              <i className="light" />
              <i className="light" />
            </span>
            <span className="title">{app?.title}</span>
            {app?.href ? (
              <a href={app.href} rel="noopener" target="_blank" className="open">
                Open {new URL(app.href).hostname.replace(/^www\./, "")} ↗
              </a>
            ) : app?.page ? (
              <Link href={app.page} className="open">
                Its own page
              </Link>
            ) : null}
          </div>
          {app?.preview && app.href ? (
            // A site that refuses framing: its snapshot fills the window and opens the real thing.
            <a href={app.href} rel="noopener" target="_blank" className="snapshot" aria-label={`Open ${app.title}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a plain snapshot, sized by the window */}
              <img src={app.preview} alt={`${app.title}, as it looks on the web`} />
              <span className="snapshot-cta">Open {new URL(app.href).hostname.replace(/^www\./, "")} ↗</span>
            </a>
          ) : app && !(app.href && app.embed !== false) ? (
            <div className="about">
              {app.label.split(/\n\n+/).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
              {app.href ? (
                <p>
                  <a href={app.href} rel="noopener" target="_blank" className="button">
                    Open {new URL(app.href).hostname.replace(/^www\./, "")} ↗
                  </a>
                </p>
              ) : null}
            </div>
          ) : null}
          {warm
            ? framed.map((a) => <iframe key={a.id} src={a.href} title={a.title} referrerPolicy="no-referrer" hidden={a.id !== app?.id} />)
            : null}
          <p className="statusbar">
            {app?.medium ? <span>{app.medium}</span> : null}
            {app?.href && app.embed === false ? <span>{app.preview ? "A snapshot; tap it for the live site, which opens in its own tab." : "This site opens in its own tab."}</span> : null}
          </p>
        </div>
        {!app ? (
          <div className="desktop">
            <ul className="icons">
              {apps.map((a, i) => (
                <li key={a.id}>
                  <button type="button" onClick={() => setAppId(a.id)} data-testid={`app-${a.id}`}>
                    <span className="icon" data-n={i} aria-hidden="true">
                      {a.title.charAt(0)}
                    </span>
                    <span className="name">{a.title}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="hint">Tap an app to open it. Esc, or a tap outside the screen, puts the computer to sleep.</p>
          </div>
        ) : null}
      </div>
    </dialog>
  );
}

interface App {
  id: string;
  title: string;
  label: string;
  medium?: string;
  href?: string;
  embed?: boolean;
  preview?: string;
  /** The work's own page, for works. */
  page?: string;
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return <>{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</>;
}
