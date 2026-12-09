/**
 * One shore loop (≤300 KB, Opus or AAC) at `public/audio/shore.opus`, started
 * muted. If the file is missing (M1–M4) nothing happens. The element is only
 * created on the first unmute, so no download happens for muted visitors.
 */
export interface Audio {
  setMuted(muted: boolean): void;
  dispose(): void;
}

export function buildAudio(src = "/audio/shore.opus"): Audio {
  let el: HTMLAudioElement | null = null;
  let disposed = false;
  return {
    setMuted(muted) {
      if (disposed) return;
      if (muted) {
        el?.pause();
        return;
      }
      if (!el) {
        el = document.createElement("audio");
        el.src = src;
        el.loop = true;
        el.preload = "auto";
        el.volume = 0.35;
        el.addEventListener("error", () => {
          el?.remove();
          el = null;
        });
      }
      el.play().catch(() => undefined);
    },
    dispose() {
      disposed = true;
      el?.pause();
      el?.remove();
      el = null;
    },
  };
}
