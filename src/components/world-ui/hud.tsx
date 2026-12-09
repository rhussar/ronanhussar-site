"use client";

import { HelpCircle, Map as MapIcon, Volume2, VolumeX } from "lucide-react";
import { useWorld, worldStore } from "@/lib/store";
import { Nudges } from "./nudges";
import { ScreenTip } from "./screen-tip";
import { ROOM_NAMES } from "@/lib/content";
import type { WorldData } from "@/world/engine";

export function Hud({ data }: { data: WorldData }) {
  const visible = useWorld((s) => s.hudVisible);
  const mode = useWorld((s) => s.mode);
  const room = useWorld((s) => s.room);
  const found = useWorld((s) => s.found);
  const muted = useWorld((s) => s.muted);
  const closing = useWorld((s) => s.closingTime);
  const pointerLocked = useWorld((s) => s.pointerLocked);
  const total = data.discoveries.length;

  return (
    <div className="hud" data-visible={visible ? "true" : "false"} aria-hidden={!visible} data-testid="hud">
      <div className="hud-top">
        <span className="chip quiet" aria-live="polite">
          {ROOM_NAMES[room]}
        </span>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="chip" aria-label={muted ? "Turn sound on" : "Turn sound off"} onClick={() => worldStore.setState({ muted: !muted })}>
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <button type="button" className="chip" aria-label="Help" onClick={() => worldStore.getState().openOverlay("help")}>
            <HelpCircle size={18} />
          </button>
        </div>
      </div>
      {/* How to move, for the first few seconds of every walk: the CSS
          animation takes it away, and leaving walk mode unmounts it so the
          next walk plays it again. */}
      {mode === "walk" ? (
        <p className="chip quiet walk-controls" role="status" data-testid="walk-controls">
          <span className="when-keys">
            <kbd className="keycap">W</kbd>
            <kbd className="keycap">A</kbd>
            <kbd className="keycap">S</kbd>
            <kbd className="keycap">D</kbd> to move &middot; arrows to look
          </span>
          <span className="when-touch">Drag to look around &middot; tap the floor to walk</span>
        </p>
      ) : null}
      {/* While the mouse has the pointer there is no cursor, so the crosshair
          is what a click is aimed with. */}
      {pointerLocked ? <span className="crosshair" aria-hidden="true" /> : null}
      {/* Taking the pointer hides the cursor, so say how to get it back. It
          unmounts with the lock, so the line plays again next time. */}
      {pointerLocked ? (
        <p className="chip quiet cursor-tip" role="status" data-testid="cursor-tip">
          <kbd className="keycap keycap-word">Esc</kbd> gives the cursor back
        </p>
      ) : null}
      <Nudges />
      <ScreenTip />
      <div className="hud-bottom">
        <span className="chip quiet" data-testid="found-counter">
          {closing ? "Closing time" : `${found.length} of ${total} found`}
        </span>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="chip" aria-label="Map" onClick={() => worldStore.getState().openOverlay("map")} data-testid="open-map">
            <MapIcon size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
