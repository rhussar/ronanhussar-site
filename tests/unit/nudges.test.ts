import { describe, expect, it } from "vitest";
import {
  NUDGES,
  NUDGE_FIRST_MS,
  NUDGE_GAP_MS,
  engagedWith,
  nudgeText,
  pickNudge,
  type NudgeId,
} from "@/lib/nudges";

const base = {
  elapsed: NUDGE_FIRST_MS,
  readyAt: NUDGE_FIRST_MS,
  busy: false,
  seen: [] as NudgeId[],
  shown: [] as NudgeId[],
};

describe("nudges", () => {
  it("says nothing for the first minute", () => {
    expect(pickNudge({ ...base, elapsed: 0 })).toBe(null);
    expect(pickNudge({ ...base, elapsed: NUDGE_FIRST_MS - 1 })).toBe(null);
    expect(pickNudge(base)).toBe("library");
  });

  it("says nothing while an overlay is open", () => {
    expect(pickNudge({ ...base, busy: true })).toBe(null);
  });

  it("offers one at a time, in order, and never the same one twice", () => {
    expect(pickNudge({ ...base, shown: ["library"] })).toBe("computer");
    expect(pickNudge({ ...base, shown: ["library", "computer"] })).toBe("video");
    expect(pickNudge({ ...base, shown: ["library", "computer", "video"] })).toBe(null);
  });

  it("skips anything the visitor found on their own", () => {
    expect(pickNudge({ ...base, seen: ["library"] })).toBe("computer");
    expect(pickNudge({ ...base, seen: ["library", "computer", "video"] })).toBe(null);
  });

  it("waits out the gap between one nudge and the next", () => {
    const afterFirst = { ...base, shown: ["library"] as NudgeId[], elapsed: NUDGE_FIRST_MS + 1_000 };
    const readyAt = afterFirst.elapsed + NUDGE_GAP_MS;
    expect(pickNudge({ ...afterFirst, readyAt, elapsed: readyAt - 1 })).toBe(null);
    expect(pickNudge({ ...afterFirst, readyAt, elapsed: readyAt })).toBe("computer");
  });

  it("shows at most three lines, however long the visit runs", () => {
    const seen: NudgeId[] = [];
    const shown: NudgeId[] = [];
    let readyAt = NUDGE_FIRST_MS;
    let lines = 0;
    for (let elapsed = 0; elapsed <= 30 * 60_000; elapsed += 500) {
      const next = pickNudge({ elapsed, readyAt, busy: false, seen, shown });
      if (!next) continue;
      shown.push(next);
      readyAt = elapsed + NUDGE_GAP_MS;
      lines++;
    }
    expect(lines).toBe(3);
    expect(shown).toEqual(NUDGES.map((n) => n.id));
  });

  it("reads engagement off the world state", () => {
    const idle = { overlay: null, selectedWorkId: null, playing: null };
    expect(engagedWith(idle)).toBe(null);
    expect(engagedWith({ ...idle, overlay: "computer" })).toBe("computer");
    expect(engagedWith({ ...idle, overlay: "video" })).toBe("video");
    expect(engagedWith({ ...idle, playing: "abc123" })).toBe("video");
    expect(engagedWith({ ...idle, overlay: "book", selectedWorkId: "book:dune" })).toBe("library");
    // The portico lectern opens the same overlay; it is not the shelf.
    expect(engagedWith({ ...idle, overlay: "book", selectedWorkId: "lectern" })).toBe(null);
  });

  it("has a line for every nudge", () => {
    for (const n of NUDGES) expect(nudgeText(n.id).length).toBeGreaterThan(10);
  });
});
