import type { Overlay } from "./store";

/**
 * Nudges: the three things in the villa a visitor can walk straight past.
 * They are not discoveries - those are small and hidden on purpose, and the
 * counter already teases them. These are whole rooms' worth of content that
 * look like scenery until you click them.
 *
 * The rule is restraint. One at a time, never one the visitor has already
 * found for themselves, never twice, and a full minute between them, so the
 * worst case over five minutes is three short lines.
 */

export type NudgeId = "library" | "computer" | "video";

/** In the order they are offered. */
export const NUDGES: ReadonlyArray<{ id: NudgeId; text: string }> = [
  { id: "library", text: "Books come off the shelf in the reading room." },
  { id: "computer", text: "The computer on the workshop desk is switched on." },
  { id: "video", text: "The big screen in the screening room plays films." },
];

/** Time in the world before the first nudge, and between one and the next. */
export const NUDGE_FIRST_MS = 60_000;
export const NUDGE_GAP_MS = 60_000;
/** How long a nudge stays up. */
export const NUDGE_SHOW_MS = 9_000;

/**
 * What the visitor is engaged with right now, if it is one of the three.
 * Opening it counts as finding it: the nudge for it never comes.
 */
export function engagedWith(s: {
  overlay: Overlay;
  selectedWorkId: string | null;
  playing: string | null;
}): NudgeId | null {
  if (s.overlay === "computer") return "computer";
  // The lectern in the portico opens the same overlay, but it is the about
  // book by the door, not the reading room's shelf.
  if (s.overlay === "book" && s.selectedWorkId?.startsWith("book:")) return "library";
  if (s.overlay === "video" || s.playing) return "video";
  return null;
}

export interface NudgePick {
  /** Milliseconds spent in the world. */
  elapsed: number;
  /** The earliest `elapsed` at which the next nudge may show. */
  readyAt: number;
  /** An overlay is open: the visitor is reading something, so keep quiet. */
  busy: boolean;
  /** Found without being told. */
  seen: readonly NudgeId[];
  /** Already nudged about, whether or not it worked. */
  shown: readonly NudgeId[];
}

/** The next nudge to show, or null to stay quiet. Pure; unit-tested. */
export function pickNudge(s: NudgePick): NudgeId | null {
  if (s.busy || s.elapsed < s.readyAt) return null;
  const next = NUDGES.find((n) => !s.seen.includes(n.id) && !s.shown.includes(n.id));
  return next ? next.id : null;
}

export function nudgeText(id: NudgeId): string {
  return NUDGES.find((n) => n.id === id)!.text;
}
