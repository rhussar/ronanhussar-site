import { benchmarkShouldDrop, refreshIntervalFrom, type Tier, lowerTier } from "@/lib/tier";

/**
 * Warm-up benchmark, hidden behind the poster: render the arrival view about
 * 60 times, ignore the first 15 frames, and drop a tier when the 90th
 * percentile frame interval is more than 1.4× the display's refresh interval.
 * Measured once more after a drop. About 1 s in total.
 */

export interface BenchResult {
  tier: Tier;
  refreshInterval: number;
  p90: number[];
}

export async function measureRefreshInterval(frames = 20): Promise<number> {
  const ts: number[] = [];
  await new Promise<void>((resolve) => {
    const tick = (t: number) => {
      ts.push(t);
      if (ts.length >= frames) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  return refreshIntervalFrom(ts);
}

export async function runBenchmark(
  startTier: Tier,
  render: () => void,
  applyTier: (t: Tier) => Promise<void> | void,
  { frames = 60, skip = 15, refreshInterval }: { frames?: number; skip?: number; refreshInterval?: number } = {},
): Promise<BenchResult> {
  const refresh = refreshInterval ?? (await measureRefreshInterval());
  let tier = startTier;
  const p90: number[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const intervals: number[] = [];
    await new Promise<void>((resolve) => {
      let last = performance.now();
      let n = 0;
      const tick = () => {
        const now = performance.now();
        render();
        intervals.push(now - last);
        last = now;
        if (++n >= frames) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const kept = intervals.slice(skip).sort((a, b) => a - b);
    p90.push(kept[Math.floor(kept.length * 0.9)] ?? 0);
    if (benchmarkShouldDrop(intervals, refresh, { skip }) && tier !== "low") {
      tier = lowerTier(tier);
      await applyTier(tier);
      continue;
    }
    break;
  }
  return { tier, refreshInterval: refresh, p90 };
}
