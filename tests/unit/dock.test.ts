import { describe, expect, it } from "vitest";
import { BOAT, DOCK, DOCK_GAP, allCollisionSegments, dockHeight, nearDock, onDock, roomById } from "@/world/layout";
import { canStand, groundHeight, walkHeight } from "@/world/terrain/height";
import { look } from "@/world/look";

describe("the jetty", () => {
  it("runs west from the gravel out over the water", () => {
    expect(DOCK.x1).toBeLessThan(DOCK.flatFromX);
    expect(DOCK.flatFromX).toBeLessThan(DOCK.x0);
    // The landward end is on the island; the seaward end is over the bay.
    expect(groundHeight(DOCK.x0 + 0.5, DOCK.z)).toBeGreaterThan(look.water.level + 0.3);
    expect(groundHeight(DOCK.x1, DOCK.z)).toBeLessThan(look.water.level);
    // The deck sits above the water for its whole length.
    for (let x = DOCK.x0; x >= DOCK.x1; x -= 0.5) expect(dockHeight(x)).toBeGreaterThan(look.water.level + 0.5);
  });

  it("ramps from the gravel down to the deck, then runs level", () => {
    expect(dockHeight(DOCK.x0)).toBe(0);
    expect(dockHeight(DOCK.flatFromX)).toBeCloseTo(DOCK.deckY);
    expect(dockHeight(DOCK.x1)).toBe(DOCK.deckY);
    expect(dockHeight((DOCK.x0 + DOCK.flatFromX) / 2)).toBeCloseTo(DOCK.deckY / 2);
    // Monotonic down the ramp.
    let prev = dockHeight(DOCK.x0);
    for (let x = DOCK.x0 - 0.1; x >= DOCK.flatFromX; x -= 0.1) {
      const h = dockHeight(x);
      expect(h).toBeLessThanOrEqual(prev + 1e-9);
      prev = h;
    }
  });

  it("is ground the visitor can stand on; the water beside it is not", () => {
    const mid = (DOCK.x0 + DOCK.x1) / 2;
    expect(onDock(mid, DOCK.z)).toBe(true);
    expect(canStand(mid, DOCK.z)).toBe(true);
    expect(walkHeight(mid, DOCK.z)).toBe(DOCK.deckY);
    // One step past either side or the end: off the deck, into the bay.
    for (const [x, z] of [[mid, DOCK.z + DOCK.width / 2 + 0.2], [mid, DOCK.z - DOCK.width / 2 - 0.2], [DOCK.x1 - 0.3, DOCK.z]] as const) {
      expect(onDock(x, z)).toBe(false);
      expect(canStand(x, z)).toBe(false);
      expect(nearDock(x, z)).toBe(true);
    }
    // Far from the jetty the coastline still holds.
    expect(nearDock(DOCK.x1 - 20, DOCK.z)).toBe(false);
    expect(nearDock(mid, DOCK.z + 12)).toBe(false);
  });

  it("puts a fished-out visitor back at its landward end, facing out", () => {
    expect(canStand(DOCK.start[0], DOCK.start[1])).toBe(true);
    expect(DOCK.start[0]).toBeGreaterThan(DOCK.x0);
    expect(Math.abs(DOCK.start[1] - DOCK.z)).toBeLessThan(DOCK.width / 2);
    expect(DOCK.startYaw).toBe(90);
    expect(DOCK.floatSeconds).toBeGreaterThan(1);
  });

  it("ends the sea wall at the jetty, leaving the ledge to the terrace open", () => {
    const [tx0, tz0, tx1] = roomById("deck").bounds;
    void tx0;
    const [g0, g1] = DOCK_GAP;
    expect(g0).toBeLessThan(DOCK.z - DOCK.width / 2);
    expect(g1).toBeGreaterThan(DOCK.z + DOCK.width / 2);
    expect(g1).toBeLessThanOrEqual(tz0);
    // No collision segment on the sea-wall line crosses the gap.
    const onLine = allCollisionSegments().filter((s) => s.a[0] === tx1 && s.b[0] === tx1);
    for (const s of onLine) {
      const lo = Math.min(s.a[1], s.b[1]), hi = Math.max(s.a[1], s.b[1]);
      expect(lo >= g1 || hi <= g0, `${s.a}→${s.b}`).toBe(true);
    }
    // The wall still runs south of it; north of it, up to the terrace, nothing.
    expect(onLine.some((s) => Math.min(s.a[1], s.b[1]) <= -39)).toBe(true);
    expect(onLine.some((s) => Math.max(s.a[1], s.b[1]) > g1 && Math.min(s.a[1], s.b[1]) < tz0)).toBe(false);
  });

  it("moors the boat in the water alongside the jetty's end, clear of the deck", () => {
    expect(groundHeight(BOAT.at[0], BOAT.at[1])).toBeLessThan(look.water.level - 1);
    expect(onDock(BOAT.at[0], BOAT.at[1])).toBe(false);
    expect(Math.abs(BOAT.at[1] - DOCK.z)).toBeGreaterThan(DOCK.width / 2 + BOAT.beam / 2);
    expect(BOAT.at[0] - BOAT.length / 2).toBeGreaterThan(DOCK.x1 - 2);
    expect(BOAT.at[0]).toBeLessThan(DOCK.x1 + 8);
  });
});
