/**
 * Quality tiers: the starting guess, the benchmark decision and the runtime
 * governor are all pure functions here so they can be unit-tested against
 * fixed inputs. See PLAN.md "Choosing the quality tier at runtime".
 */

export type Tier = "low" | "medium" | "high";
export const TIER_ORDER: Tier[] = ["low", "medium", "high"];

export interface TierSpec {
  maxPixelRatio: number;
  /** Floor the governor may lower the pixel ratio to. */
  minPixelRatio: number;
  antialias: boolean;
  post: "none" | "aa" | "aa+gtao";
  shadowMapSize: number;
  photoSize: 512 | 1024;
  heroPhotoSize: 1024 | 2048;
  maxDrawCalls: number;
  maxTriangles: number;
  maxTextureMB: number;
  targetFps: number;
  grassDensity: number;
  highPerformance: boolean;
}

export const TIERS: Record<Tier, TierSpec> = {
  low: {
    maxPixelRatio: 1.0,
    minPixelRatio: 0.75,
    antialias: false,
    post: "none",
    shadowMapSize: 1024,
    photoSize: 512,
    heroPhotoSize: 1024,
    maxDrawCalls: 100,
    maxTriangles: 150_000,
    maxTextureMB: 48,
    targetFps: 30,
    grassDensity: 0.35,
    highPerformance: false,
  },
  medium: {
    maxPixelRatio: 1.5,
    minPixelRatio: 1.0,
    antialias: true,
    post: "aa",
    shadowMapSize: 2048,
    photoSize: 1024,
    heroPhotoSize: 1024,
    maxDrawCalls: 150,
    maxTriangles: 300_000,
    maxTextureMB: 96,
    targetFps: 50,
    grassDensity: 0.7,
    highPerformance: false,
  },
  high: {
    maxPixelRatio: 2.0,
    minPixelRatio: 1.5,
    antialias: true,
    post: "aa+gtao",
    shadowMapSize: 4096,
    photoSize: 1024,
    heroPhotoSize: 2048,
    maxDrawCalls: 250,
    maxTriangles: 800_000,
    maxTextureMB: 256,
    targetFps: 60,
    grassDensity: 1.0,
    highPerformance: true,
  },
};

export const TIER_KEY = "rh.tier";
export const TIER_TTL_MS = 30 * 24 * 3600 * 1000;

export interface GuessInputs {
  /** `?tier=` query override. */
  override?: string | null;
  /** Saved tier from an earlier visit, already checked for age. */
  saved?: Tier | null;
  coarsePointer: boolean;
  /** Chromium only; undefined on Safari. */
  deviceMemory?: number;
  hardwareConcurrency?: number;
  saveData: boolean;
}

export function isTier(v: unknown): v is Tier {
  return v === "low" || v === "medium" || v === "high";
}

/** Starting guess before any WebGL. First match wins. */
export function guessTier(i: GuessInputs): Tier {
  if (isTier(i.override)) return i.override;
  if (i.saved && isTier(i.saved)) return i.saved;
  if (i.saveData) return "low";
  if (i.coarsePointer) return "medium";
  if ((i.deviceMemory !== undefined && i.deviceMemory <= 4) ||
      (i.hardwareConcurrency !== undefined && i.hardwareConcurrency <= 4)) {
    return "low";
  }
  return "high";
}

export function lowerTier(t: Tier): Tier {
  const i = TIER_ORDER.indexOf(t);
  return TIER_ORDER[Math.max(0, i - 1)]!;
}

export function raiseTier(t: Tier): Tier {
  const i = TIER_ORDER.indexOf(t);
  return TIER_ORDER[Math.min(TIER_ORDER.length - 1, i + 1)]!;
}

export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[idx]!;
}

/**
 * Benchmark decision. `intervals` are frame intervals in ms for the warm-up
 * render; the first `skip` are ignored. Returns true when the tier should drop.
 */
export function benchmarkShouldDrop(
  intervals: number[],
  refreshIntervalMs: number,
  { skip = 15, factor = 1.4 } = {},
): boolean {
  const kept = intervals.slice(skip).filter((x) => Number.isFinite(x) && x > 0);
  if (kept.length < 10) return false;
  const sorted = [...kept].sort((a, b) => a - b);
  return percentile(sorted, 0.9) > refreshIntervalMs * factor;
}

/** Estimate the display refresh interval from rAF timestamps. */
export function refreshIntervalFrom(timestamps: number[]): number {
  const d: number[] = [];
  for (let i = 1; i < timestamps.length; i++) d.push(timestamps[i]! - timestamps[i - 1]!);
  const sorted = d.filter((x) => x > 0).sort((a, b) => a - b);
  if (sorted.length === 0) return 1000 / 60;
  const median = sorted[Math.floor(sorted.length / 2)]!;
  // Snap to the common refresh rates so 16.9 ms reads as 60 Hz.
  const candidates = [1000 / 30, 1000 / 60, 1000 / 90, 1000 / 120, 1000 / 144];
  let best = candidates[1]!;
  for (const c of candidates) if (Math.abs(c - median) < Math.abs(best - median)) best = c;
  return best;
}

/* ── Runtime governor ────────────────────────────────────────────────── */

export type GovernorLevel = 0 | 1 | 2 | 3;
// 0 = full for the tier, then successive reductions:
// 1 = post-processing off, 2 = grass density halved, 3 = shadow map halved.
// Only after all three does the pixel ratio come down: a lower resolution
// softens every window frame and door plank on screen, and since the frames
// that miss are the ones where the visitor is moving, dropping resolution
// first made the world blur whenever they walked and sharpen when they stood
// still. Grass and shadow resolution cost far less to lose.

/** Consecutive missed windows before the governor lowers anything. */
export const DROP_PATIENCE = 2;

/**
 * Clean windows required before each step back up, so a session that recovers
 * gets its quality back without flapping: 10 s of clean frames buys the first
 * step, 20 s the second, 40 s the third, and that is the lot. A device that
 * keeps missing after a raise spends its patience and settles.
 */
export const RAISE_PATIENCE = [5, 10, 20];
/** Below this many samples a p90 is just the worst frame, so the median rules. */
export const P90_MIN_SAMPLES = 20;
/** Fewer than this in a 2 s window is not a measurement of anything. */
export const MIN_SAMPLES = 4;

export interface GovernorState {
  tier: Tier;
  pixelRatio: number;
  level: GovernorLevel;
  /** Steps back up so far; each one costs a longer clean run than the last. */
  raises: number;
  /** Consecutive good windows, for stepping up. */
  goodWindows: number;
  /** Consecutive missed windows, for stepping down. */
  badWindows: number;
}

export function initialGovernor(tier: Tier, devicePixelRatio: number): GovernorState {
  return {
    tier,
    pixelRatio: Math.min(TIERS[tier].maxPixelRatio, devicePixelRatio),
    level: 0,
    raises: 0,
    goodWindows: 0,
    badWindows: 0,
  };
}

export interface GovernorAction {
  next: GovernorState;
  changed: boolean;
}

/**
 * One 2 s window of frame intervals. After `DROP_PATIENCE` missed windows in
 * a row, drop post, then grass, then the shadow map, and only then the pixel
 * ratio by 0.25 down to the tier's floor; step back up after a clean run —
 * resolution first — with `RAISE_PATIENCE` windows between attempts.
 *
 * The miss test is the 90th percentile against 1.25× the target interval —
 * but only where the window holds enough frames for a p90 to mean more than
 * "the worst one". A sparse window is not a noisy measurement, it is a slow
 * device: 2 s that fit a handful of frames. Judging those by the p90 with a
 * 20-frame floor left the governor silent below 10 fps, which is exactly where
 * it is needed, so they are judged by the median, which no single hitch moves.
 */
export function governorStep(
  state: GovernorState,
  intervals: number[],
  refreshIntervalMs: number,
): GovernorAction {
  if (intervals.length < MIN_SAMPLES) return { next: state, changed: false };
  const spec = TIERS[state.tier];
  const targetInterval = Math.max(refreshIntervalMs, 1000 / spec.targetFps);
  const sorted = [...intervals].sort((a, b) => a - b);
  const measured = percentile(sorted, sorted.length >= P90_MIN_SAMPLES ? 0.9 : 0.5);
  const missing = measured > targetInterval * 1.25;

  if (missing) {
    const badWindows = state.badWindows + 1;
    if (badWindows < DROP_PATIENCE) return { next: { ...state, goodWindows: 0, badWindows }, changed: false };
    const next: GovernorState = { ...state, goodWindows: 0, badWindows: 0 };
    if (state.level < 3) {
      next.level = (state.level + 1) as GovernorLevel;
      return { next, changed: true };
    }
    if (state.pixelRatio - 0.25 >= spec.minPixelRatio - 1e-6) {
      next.pixelRatio = Math.round((state.pixelRatio - 0.25) * 100) / 100;
      return { next, changed: true };
    }
    return { next, changed: false };
  }

  const goodWindows = state.goodWindows + 1;
  const patience = RAISE_PATIENCE[state.raises];
  if (patience !== undefined && goodWindows >= patience) {
    const next: GovernorState = { ...state, goodWindows: 0, badWindows: 0, raises: state.raises + 1 };
    if (state.pixelRatio + 0.25 <= spec.maxPixelRatio + 1e-6) {
      next.pixelRatio = Math.round((state.pixelRatio + 0.25) * 100) / 100;
      return { next, changed: true };
    }
    if (state.level > 0) {
      next.level = (state.level - 1) as GovernorLevel;
      return { next, changed: true };
    }
    return { next: { ...state, goodWindows, badWindows: 0 }, changed: false };
  }
  return { next: { ...state, goodWindows, badWindows: 0 }, changed: false };
}

/* ── Persistence (browser only) ──────────────────────────────────────── */

export function loadSavedTier(now = Date.now()): Tier | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(TIER_KEY);
    if (!raw) return null;
    const { tier, at } = JSON.parse(raw) as { tier: unknown; at: number };
    if (!isTier(tier) || typeof at !== "number") return null;
    if (now - at > TIER_TTL_MS) return null;
    return tier;
  } catch {
    return null;
  }
}

export function saveTier(tier: Tier, now = Date.now()) {
  try {
    localStorage.setItem(TIER_KEY, JSON.stringify({ tier, at: now }));
  } catch {
    /* ignore */
  }
}
