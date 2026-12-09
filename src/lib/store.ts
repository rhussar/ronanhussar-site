import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import type { RoomId } from "@/content/types";
import type { Tier } from "./tier";

/**
 * One plain store shared by the engine (writes at most a few times a second)
 * and React (reads through selectors). Nothing in here changes every frame;
 * per-frame data such as the camera stays inside the engine.
 */

export type Mode =
  | "page" // normal page; poster or canvas behind, scrolling drives arrival
  | "walk"; // free walking; page content inert

export type EngineStatus =
  | "idle" // not requested yet
  | "unsupported" // probe failed, page-only
  | "loading" // chunk + assets
  | "benchmarking"
  | "ready"
  | "failed";

export type Overlay = null | "label" | "video" | "map" | "help" | "channels" | "computer" | "book";

export interface WorldState {
  mode: Mode;
  engineStatus: EngineStatus;
  engineError?: string;
  tier: Tier | null;
  /** Renderer string reported by WebGL (unmasked when available). */
  rendererName?: string;
  /** 0..1 progress along the arrival spline. */
  arrival: number;
  room: RoomId | "outside";
  selectedWorkId: string | null;
  selectedVideoId: string | null;
  /** The video on the screening room's big screen, if any. */
  playing: string | null;
  /** True while that video is paused (the embed reports it). */
  paused: boolean;
  /** True while the visitor holds the screening room's remote (a docked panel, not an overlay). */
  remoteUp: boolean;
  /** True while the canvas holds the pointer: the mouse looks, and the HUD shows a crosshair. */
  pointerLocked: boolean;
  found: string[];
  hintVisible: boolean;
  closingTime: boolean;
  overlay: Overlay;
  hudVisible: boolean;
  muted: boolean;
  reducedMotion: boolean;
  touch: boolean;
  /** Last governor report, for the debug panel and tests. */
  perf: { fps: number; pixelRatio: number; drawCalls: number; triangles: number; textureMB: number };

  set: (patch: Partial<WorldState>) => void;
  markFound: (id: string) => void;
  openOverlay: (o: Overlay) => void;
  closeOverlay: () => void;
}

export const FOUND_KEY = "rh.found";
export const HINT_AFTER_FINDS = 3;
export const HINT_AFTER_MS = 120_000;

function loadFound(): string[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(FOUND_KEY);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export const worldStore = createStore<WorldState>()((set, get) => ({
  mode: "page",
  engineStatus: "idle",
  tier: null,
  arrival: 0,
  room: "outside",
  selectedWorkId: null,
  selectedVideoId: null,
  playing: null,
  paused: false,
  remoteUp: false,
  found: [],
  pointerLocked: false,
  hintVisible: false,
  closingTime: false,
  overlay: null,
  hudVisible: false,
  muted: true,
  reducedMotion: false,
  touch: false,
  perf: { fps: 0, pixelRatio: 1, drawCalls: 0, triangles: 0, textureMB: 0 },

  set: (patch) => set(patch),
  markFound: (id) => {
    const { found } = get();
    if (found.includes(id)) return;
    const next = [...found, id];
    try {
      localStorage.setItem(FOUND_KEY, JSON.stringify(next));
    } catch {
      /* private mode */
    }
    set({ found: next, hintVisible: false });
  },
  openOverlay: (overlay) => set({ overlay }),
  closeOverlay: () => set({ overlay: null }),
}));

/** Hydrate persisted bits after mount (never during SSR). */
export function hydrateWorldStore() {
  worldStore.setState({
    found: loadFound(),
    reducedMotion:
      typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches,
    touch: typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches,
  });
}

export function useWorld<T>(selector: (s: WorldState) => T): T {
  return useStore(worldStore, selector);
}
