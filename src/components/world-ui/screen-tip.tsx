"use client";

import { useEffect, useState } from "react";
import { useWorld, worldStore } from "@/lib/store";

/**
 * Remembered per browser, so a returning visitor is not told twice. Bumped
 * with the wording, so everyone who saw the old line gets this one once.
 */
const KEY = "rh.screenTip.v2";
const SHOW_MS = 9_000;

function seen(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function remember() {
  try {
    window.localStorage.setItem(KEY, "1");
  } catch {
    /* private window: they may be told again next visit */
  }
}

/**
 * The first time a visitor walks into the screening room, one line in the
 * middle of the view says the big screen plays: the channel page on it looks
 * like a picture until you click a video. It sits just under the crosshair,
 * clear of the bottom slot the controls and the nudges share, so nothing
 * else can cover it. It waits for any open overlay to close (arriving by the
 * map, say) before it counts as shown, and goes after `SHOW_MS`, on leaving
 * the room, or as soon as a video starts.
 */
export function ScreenTip() {
  const mode = useWorld((s) => s.mode);
  const room = useWorld((s) => s.room);
  const playing = useWorld((s) => s.playing);
  const [up, setUp] = useState(false);

  // Watched from the store rather than in an effect on `room`: the tip is
  // raised from the subscription callback, once, the moment they arrive.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      const st = worldStore.getState();
      if (timer || st.mode !== "walk" || st.room !== "screening" || st.overlay || seen()) return;
      remember();
      setUp(true);
      timer = setTimeout(() => setUp(false), SHOW_MS);
    };
    check();
    const off = worldStore.subscribe(check);
    return () => { off(); clearTimeout(timer); };
  }, []);

  if (!up || mode !== "walk" || room !== "screening" || playing) return null;
  return (
    <p className="hud-hint hud-hint-center" role="status" data-testid="screen-tip">
      Click around on the screen to watch a video.
    </p>
  );
}
