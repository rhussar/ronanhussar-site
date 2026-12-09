import { describe, expect, it } from "vitest";
import { benchmarkShouldDrop, DROP_PATIENCE, governorStep, guessTier, initialGovernor, refreshIntervalFrom, TIERS, type GovernorState } from "@/lib/tier";

describe("tier guess", () => {
  const base = { override: null, saved: null, coarsePointer: false, saveData: false };
  it("honours the override first", () => {
    expect(guessTier({ ...base, override: "low", saved: "high" })).toBe("low");
  });
  it("then the saved tier", () => {
    expect(guessTier({ ...base, saved: "medium", coarsePointer: true })).toBe("medium");
  });
  it("Save-Data → low, coarse pointer → medium", () => {
    expect(guessTier({ ...base, saveData: true, coarsePointer: true })).toBe("low");
    expect(guessTier({ ...base, coarsePointer: true })).toBe("medium");
  });
  it("small Chromium devices → low; otherwise high", () => {
    expect(guessTier({ ...base, deviceMemory: 4 })).toBe("low");
    expect(guessTier({ ...base, hardwareConcurrency: 4 })).toBe("low");
    expect(guessTier({ ...base, deviceMemory: 8, hardwareConcurrency: 8 })).toBe("high");
    expect(guessTier(base)).toBe("high"); // Safari: no deviceMemory
  });
});

describe("benchmark", () => {
  it("drops when p90 is above 1.4× the refresh interval", () => {
    const slow = Array.from({ length: 60 }, (_, i) => (i < 15 ? 40 : 30));
    expect(benchmarkShouldDrop(slow, 1000 / 60)).toBe(true);
    const fine = Array.from({ length: 60 }, () => 16.8);
    expect(benchmarkShouldDrop(fine, 1000 / 60)).toBe(false);
  });
  it("ignores the warm-up frames", () => {
    const warm = Array.from({ length: 60 }, (_, i) => (i < 15 ? 200 : 16.6));
    expect(benchmarkShouldDrop(warm, 1000 / 60)).toBe(false);
  });
  it("snaps the refresh interval to a common rate", () => {
    const ts = Array.from({ length: 30 }, (_, i) => i * 8.4);
    expect(refreshIntervalFrom(ts)).toBeCloseTo(1000 / 120, 3);
  });
});

describe("governor", () => {
  const refresh = 1000 / 60;
  const miss = Array.from({ length: 60 }, () => 26);
  const good = Array.from({ length: 60 }, () => 16.5);
  /** Enough missed windows in a row for one step down. */
  const drop = (g: GovernorState) => {
    for (let i = 0; i < DROP_PATIENCE; i++) g = governorStep(g, miss, refresh).next;
    return g;
  };
  it("lowers post, grass and shadows first, and only then the pixel ratio", () => {
    let g = initialGovernor("high", 2);
    expect(g.pixelRatio).toBe(2);
    g = drop(g);
    expect(g.level).toBe(1);
    expect(g.pixelRatio).toBe(2);
    g = drop(g);
    g = drop(g);
    expect(g.level).toBe(3);
    expect(g.pixelRatio).toBe(2);
    g = drop(g);
    expect(g.pixelRatio).toBe(1.75);
    g = drop(g);
    expect(g.pixelRatio).toBe(TIERS.high.minPixelRatio);
    const last = governorStep(governorStep(g, miss, refresh).next, miss, refresh);
    expect(last.changed).toBe(false);
  });
  it("waits for a second missed window before dropping anything", () => {
    const g = initialGovernor("high", 2);
    const one = governorStep(g, miss, refresh);
    expect(one.changed).toBe(false);
    expect(one.next.badWindows).toBe(1);
    // A clean window in between forgives the first.
    const forgiven = governorStep(one.next, good, refresh).next;
    expect(forgiven.badWindows).toBe(0);
    expect(governorStep(forgiven, miss, refresh).changed).toBe(false);
  });
  it("gets its resolution back before its grass and shadows", () => {
    let g = initialGovernor("high", 2);
    for (let i = 0; i < 4; i++) g = drop(g);
    expect(g.level).toBe(3);
    expect(g.pixelRatio).toBe(1.75);
    for (let i = 0; i < 5; i++) g = governorStep(g, good, refresh).next;
    expect(g.pixelRatio).toBe(2);
    expect(g.level).toBe(3);
    for (let i = 0; i < 10; i++) g = governorStep(g, good, refresh).next;
    expect(g.level).toBe(2);
  });
  it("steps back up again after a longer clean run, then settles", () => {
    // Start with post, grass and shadows already gone, so each step is resolution.
    let g: GovernorState = { ...initialGovernor("medium", 2), level: 3 };
    const fall = () => (g = drop(g));
    const clean = (n: number) => {
      for (let i = 0; i < n; i++) g = governorStep(g, good, refresh).next;
    };

    fall();
    expect(g.pixelRatio).toBe(1.25);
    clean(5); // the first step up costs 5 clean windows
    expect(g.pixelRatio).toBe(1.5);

    fall();
    clean(5); // the second costs 10, so a five-window run buys nothing
    expect(g.pixelRatio).toBe(1.25);
    clean(5);
    expect(g.pixelRatio).toBe(1.5);

    fall();
    clean(20); // the third and last costs 20
    expect(g.pixelRatio).toBe(1.5);

    fall();
    clean(50); // patience spent: a brief stall no longer costs the session
    expect(g.pixelRatio).toBe(1.25);
    expect(g.raises).toBe(3);
  });
  it("ignores windows with too few frames to measure", () => {
    const g = initialGovernor("low", 1);
    expect(governorStep(g, [30, 30], refresh).changed).toBe(false);
  });
  it("acts on a slow device, whose window holds only a handful of frames", () => {
    // 2 s at ~6 fps. A 20-frame floor left the governor silent below 10 fps.
    const slow = Array.from({ length: 8 }, () => 160);
    const step = governorStep(governorStep(initialGovernor("low", 1), slow, refresh).next, slow, refresh);
    expect(step.changed).toBe(true);
    expect(step.next.level).toBe(1);
  });
  it("does not drop on one hitch in a sparse window", () => {
    // Six frames, one of them long: the median still says the device is fine.
    const hitch = [16.5, 16.5, 16.5, 16.5, 16.5, 400];
    expect(governorStep(initialGovernor("high", 2), hitch, refresh).changed).toBe(false);
  });
});
