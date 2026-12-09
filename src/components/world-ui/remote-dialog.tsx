"use client";

import { useEffect, useRef, type RefObject } from "react";
import { useWorld, worldStore } from "@/lib/store";
import type { World, WorldData } from "@/world/engine";

/**
 * The screening room's remote, picked up off the coffee table: three
 * buttons, docked bottom-right in hand rather than opened as an overlay,
 * so the screen stays in view and the visitor can still look around and
 * tap the picture. Play/Pause runs the big screen (the first press starts
 * the latest video); Back and Next step through the channel's videos.
 * Escape or × puts it down.
 */
export function RemoteDialog({ world, data }: { world: RefObject<World | null>; data: WorldData }) {
  const open = useWorld((s) => s.remoteUp);
  const playing = useWorld((s) => s.playing);
  const paused = useWorld((s) => s.paused);
  const ref = useRef<HTMLDialogElement>(null);
  const onScreen = playing ? data.feeds.videos.find((v) => v.id === playing) : undefined;
  const empty = data.feeds.videos.length === 0;
  const putDown = () => worldStore.setState({ remoteUp: false });

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.show();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") putDown();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const showsPause = !!playing && !paused;
  return (
    <dialog ref={ref} className="panel remote" aria-label="Remote" data-testid="remote-dialog">
      <div className="handset">
        <p className="caption">Screening room</p>
        <div className="transport">
          <button type="button" className="step" onClick={() => world.current?.tv.prev()} disabled={empty} aria-label="Back">
            <span aria-hidden="true">⏮</span>
          </button>
          <button type="button" className="play" onClick={() => world.current?.tv.toggle()} disabled={empty} aria-label={showsPause ? "Pause" : "Play"}>
            <span className="glyph" aria-hidden="true">{showsPause ? "❚❚" : "▶"}</span>
            <span className="word">{showsPause ? "Pause" : "Play"}</span>
          </button>
          <button type="button" className="step" onClick={() => world.current?.tv.next()} disabled={empty} aria-label="Next">
            <span aria-hidden="true">⏭</span>
          </button>
        </div>
        <p className="now">{onScreen ? <strong>{onScreen.title}</strong> : empty ? "No videos yet." : "Nothing on."}</p>
        <button type="button" className="dialog-close" aria-label="Put the remote down" onClick={putDown}>
          ×
        </button>
      </div>
    </dialog>
  );
}
