"use client";

import { useEffect, useRef, type RefObject } from "react";
import { useWorld, worldStore } from "@/lib/store";
import { rooms } from "@/world/layout";
import type { World } from "@/world/engine";

/** A floor plan drawn from layout.ts. Tap a room to walk to it. */
export function MapDialog({ world }: { world: RefObject<World | null> }) {
  const overlay = useWorld((s) => s.overlay);
  const here = useWorld((s) => s.room);
  const ref = useRef<HTMLDialogElement>(null);
  const open = overlay === "map";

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
      if (worldStore.getState().overlay === "map") worldStore.getState().closeOverlay();
    };
    d.addEventListener("close", onClose);
    return () => d.removeEventListener("close", onClose);
  }, []);

  const indoor = rooms.filter((r) => r.id !== "outside");
  // Plan view: X across, Z down. Bounds X −26..+13, Z −18..+18, with margins.
  const vb = { x: -28, y: -20, w: 50, h: 40 };
  return (
    <dialog ref={ref} className="panel" aria-label="Map">
      <div className="wall-label relative map">
        <p className="caption">Floor plan</p>
        <svg viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} role="img" aria-label="Floor plan of the pavilion">
          {indoor.map((r) => {
            const [x0, z0, x1, z1] = r.bounds;
            // A name wider than its room (about 0.8 units a character) wraps one word a line.
            const lines = r.name.length * 0.8 > x1 - x0 - 1 ? r.name.split(" ") : [r.name];
            return (
              <g key={r.id}>
                <rect
                  className={`room${here === r.id ? " here" : ""}`}
                  x={x0}
                  y={z0}
                  width={x1 - x0}
                  height={z1 - z0}
                  onClick={() => {
                    world.current?.hooks.walkTo((x0 + x1) / 2, (z0 + z1) / 2);
                    ref.current?.close();
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={`Walk to ${r.name}`}
                />
                <text x={(x0 + x1) / 2} y={(z0 + z1) / 2 - (lines.length - 1) * 1.0} textAnchor="middle" dominantBaseline="middle">
                  {lines.map((line, i) => (
                    <tspan key={i} x={(x0 + x1) / 2} dy={i === 0 ? 0 : 2.0}>
                      {line}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          })}
          <text x={14} y={0} dominantBaseline="middle" className="note">
            ← entrance
          </text>
        </svg>
        <button type="button" className="dialog-close" aria-label="Close" onClick={() => ref.current?.close()}>
          ×
        </button>
      </div>
    </dialog>
  );
}
