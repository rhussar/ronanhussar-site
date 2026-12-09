"use client";

import { useEffect, useRef, useState } from "react";
import { useWorld, worldStore } from "@/lib/store";
import {
  NUDGE_FIRST_MS,
  NUDGE_GAP_MS,
  NUDGE_SHOW_MS,
  engagedWith,
  nudgeText,
  pickNudge,
  type NudgeId,
} from "@/lib/nudges";

/** How often the clock is read. Coarse on purpose: nothing here is per-frame. */
const TICK_MS = 500;
/**
 * The most one tick may add. Browsers throttle timers in a background tab -
 * badly, and by an amount they do not promise - so a tick is asked how long
 * it really took rather than assumed to be TICK_MS. The cap is what stops a
 * tab left open in another window from banking an hour of "time in the
 * world" and then nudging three times the moment it is looked at again.
 */
const TICK_CAP_MS = TICK_MS * 4;

/**
 * The screening-room tip (screen-tip.tsx) says the big screen plays the first
 * time a visitor walks in, and remembers itself per browser under this key.
 * It teaches exactly what the "video" nudge teaches, so once it has run the
 * nudge has nothing left to say. The key is repeated rather than imported
 * because the tip owns it; if it ever moves, this falls back to nudging, not
 * to breaking.
 */
const SCREEN_TIP_KEY = "rh.screenTip.v2";

function screenTipHasRun(): boolean {
  try {
    return window.localStorage.getItem(SCREEN_TIP_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * The three nudges (see lib/nudges.ts). This holds the clock and the two
 * short lists - found, and already-mentioned - and renders at most one line
 * at a time in the HUD's hint slot.
 *
 * The clock runs only in walk mode, so a visitor who reads the entrance for
 * five minutes is not already overdue when they step inside. The bookkeeping
 * lives in refs and is advanced from the interval, never from an effect body
 * or a state updater: React may call an updater twice, and these lists must
 * be appended to exactly once.
 */
export function Nudges() {
  const mode = useWorld((s) => s.mode);

  const [current, setCurrent] = useState<NudgeId | null>(null);
  const showing = useRef<NudgeId | null>(null);
  const elapsed = useRef(0);
  const lastAt = useRef(0);
  const readyAt = useRef(NUDGE_FIRST_MS);
  const until = useRef(0);
  const seen = useRef<NudgeId[]>([]);
  const shown = useRef<NudgeId[]>([]);

  // Finding one of the three on your own retires its nudge. Watched straight
  // from the store rather than through selectors: this changes no rendering,
  // and a subscription catches an overlay opened and shut between two ticks.
  useEffect(() => {
    const record = () => {
      const id = engagedWith(worldStore.getState());
      if (id && !seen.current.includes(id)) seen.current.push(id);
      if (screenTipHasRun() && !seen.current.includes("video")) seen.current.push("video");
    };
    record();
    return worldStore.subscribe(record);
  }, []);

  useEffect(() => {
    if (mode !== "walk") return;
    lastAt.current = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      elapsed.current += Math.min(now - lastAt.current, TICK_CAP_MS);
      lastAt.current = now;
      const up = showing.current;
      if (up) {
        // Down when its time is up, or the moment they find it anyway.
        if (elapsed.current < until.current && !seen.current.includes(up)) return;
        readyAt.current = elapsed.current + NUDGE_GAP_MS;
        showing.current = null;
        setCurrent(null);
        return;
      }
      // The screening-room tip shares this slot. Ours is not showing here, so
      // anything in it is theirs: one line at a time, whoever raised it.
      if (document.querySelector(".hud-hint")) return;
      if (screenTipHasRun() && !seen.current.includes("video")) seen.current.push("video");
      const next = pickNudge({
        elapsed: elapsed.current,
        readyAt: readyAt.current,
        busy: worldStore.getState().overlay !== null,
        seen: seen.current,
        shown: shown.current,
      });
      if (!next) return;
      shown.current.push(next);
      until.current = elapsed.current + NUDGE_SHOW_MS;
      showing.current = next;
      setCurrent(next);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [mode]);

  if (mode !== "walk" || !current) return null;
  return (
    <p className="hud-hint" role="status" data-testid="nudge" data-nudge={current}>
      {nudgeText(current)}
    </p>
  );
}
