"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from "react";
import Link from "next/link";
import { useWorld, worldStore } from "@/lib/store";
import { ROOM_NAMES, getWork } from "@/lib/content";
import type { World, WorldData } from "@/world/engine";
import { WallLabel } from "../wall-label";

/**
 * The label panel: a native <dialog>. Opens as a glide lands on a piece,
 * for discoveries, channels, essays, and the help sheet.
 */
export function LabelDialog({ world, data }: { world: RefObject<World | null>; data: WorldData }) {
  const overlay = useWorld((s) => s.overlay);
  const selected = useWorld((s) => s.selectedWorkId);
  const ref = useRef<HTMLDialogElement>(null);
  const open = overlay === "label" || overlay === "help";

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClose = () => {
      if (worldStore.getState().overlay) worldStore.getState().closeOverlay();
    };
    d.addEventListener("close", onClose);
    return () => d.removeEventListener("close", onClose);
  }, []);

  const content = (() => {
    if (overlay === "help") {
      return (
        <WallLabel id="help" title="Guest Guide">
          <div className="guide when-keys">
            <div className="guide-group">
              <div className="keys" aria-hidden="true">
                <Key>W</Key>
                <Key row={2}>A</Key>
                <Key row={2}>S</Key>
                <Key row={2}>D</Key>
              </div>
              <p className="guide-label">Move</p>
            </div>
            <div className="guide-group">
              <div className="keys" aria-hidden="true">
                <Key>↑</Key>
                <Key row={2}>←</Key>
                <Key row={2}>↓</Key>
                <Key row={2}>→</Key>
              </div>
              <p className="guide-label">Look</p>
            </div>
            <div className="guide-group">
              <div className="keys" aria-hidden="true">
                <Key row={2} wide>
                  Space
                </Key>
              </div>
              <p className="guide-label">Jump</p>
            </div>
            <p className="sr-only">W A S D to move, the arrow keys to look around, Space to jump.</p>
          </div>
          <ul className="guide-extras when-keys">
            <li>
              <kbd>Click</kbd> then move the mouse to look
            </li>
            <li>
              <kbd>Esc</kbd> &mdash; or a double-click on nothing &mdash; gives the cursor back
            </li>
            <li>
              <kbd>Shift</kbd> walk faster
            </li>
            <li>
              <kbd>N</kbd> <kbd>P</kbd> next / previous piece
            </li>
            <li>
              <kbd>Esc</kbd> close a label
            </li>
          </ul>
          <p className="when-touch">Drag to look. Tap the floor to walk there, or tap a piece to go to it.</p>
          <p className="guide-note">There are {data.discoveries.length} things to find that aren&apos;t on the walls.</p>
        </WallLabel>
      );
    }
    if (!selected) return null;
    if (selected.startsWith("discovery:")) {
      const d = data.discoveries.find((x) => x.id === selected.slice(10));
      if (!d) return null;
      return (
        <WallLabel id="label" kicker="Found" title={d.title}>
          <p>{d.label}</p>
        </WallLabel>
      );
    }
    if (selected.startsWith("channel:")) {
      const c = data.channels.find((x) => x.id === selected.slice(8));
      if (!c) return null;
      const action = c.id === "calendar" ? c.cta : `${c.cta} on ${c.label}`;
      const own = c.id !== "calendar" && c.id !== "leland";
      return (
        <div id="label" className="channel-card" style={{ "--brand": BRAND[c.id] } as CSSProperties} aria-labelledby="label-title">
          <h2 id="label-title">{c.label}</h2>
          <p className="handle">{c.handle}</p>
          {c.id === "leland" && c.blurb ? <p className="handle">{c.blurb}</p> : null}
          <a href={c.url} target="_blank" rel={own ? "me noopener" : "noopener"} className="button channel-cta" onClick={() => ref.current?.close()}>
            {action}
            <span className="sr-only"> (opens in a new tab)</span>
            <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16">
              <path d="M6 3h7v7M13 3 4 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </a>
          <p className="new-tab" aria-hidden="true">Opens in a new tab</p>
        </div>
      );
    }
    if (selected.startsWith("essay:")) {
      const e = data.feeds.essays.find((x) => x.id === selected.slice(6));
      if (!e) return null;
      return (
        <WallLabel id="label" kicker="Essay" title={e.title} meta={new Date(e.published).toLocaleDateString("en-GB", { year: "numeric", month: "long" })}>
          {e.summary ? <p>{e.summary}</p> : null}
          <p>
            <a href={e.url} rel="noopener" className="button">
              Read on Substack
            </a>
          </p>
        </WallLabel>
      );
    }
    const w = getWork(selected);
    if (!w) return null;
    return (
      <WallLabel id="label" kicker={ROOM_NAMES[w.room]} title={w.title} meta={[w.date, w.medium].filter(Boolean).join(" · ")}>
        {w.label.split(/\n\n+/).map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        <p className="button-row" style={{ marginTop: 8 }}>
          {w.href ? (
            <a href={w.href} rel="noopener" className="button secondary">
              Open
            </a>
          ) : null}
          <Link href={`/w/${w.id}`} className="button secondary" onClick={() => world.current?.exitWalk()}>
            Its own page
          </Link>
        </p>
      </WallLabel>
    );
  })();

  return (
    <dialog ref={ref} className={selected?.startsWith("channel:") && overlay === "label" ? "panel channel" : "panel"} aria-label="Wall label" data-testid="label-dialog">
      <div className="wall-label relative" style={{ padding: 0, borderLeft: 0, background: "transparent", boxShadow: "none" }}>
        {content}
        <button type="button" className="dialog-close" aria-label="Close" onClick={() => ref.current?.close()}>
          ×
        </button>
      </div>
    </dialog>
  );
}

/** Each channel's button takes its own colour. */
const BRAND: Record<string, string> = {
  youtube: "#e0002b",
  instagram: "linear-gradient(45deg, #f58529, #dd2a7b 50%, #8134af 80%, #515bd4)",
  linkedin: "#0a66c2",
  x: "#111",
  calendar: "#1a73e8",
  substack: "#ff6719",
  github: "#24292f",
  leland: "#0d6b4f",
};

function Key({ children, row = 1, wide = false }: { children: ReactNode; row?: 1 | 2; wide?: boolean }) {
  return <kbd className={`key${wide ? " key-wide" : ""}`} style={{ gridRow: row, gridColumn: row === 1 && !wide ? 2 : undefined }}>{children}</kbd>;
}
