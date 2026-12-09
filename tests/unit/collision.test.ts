import { describe, expect, it } from "vitest";
import { allCollisionSegments, DOCK, DOCK_PATH_X, onDock, SEA_WALL_TOP, standTop, PLAYER_RADIUS, props, SPAWN } from "@/world/layout";
import { distanceToSegment, lineOfSight, moveCircle, resolveCircle } from "@/world/player/collision";
import { makeInput, makePlayer, stepPlayer } from "@/world/player/controls";
import { ISLAND, canStand, groundHeight, pathMask, shoreLevel, walkHeight } from "@/world/terrain/height";
import { mulberry32 } from "@/world/terrain/terrain";

const segments = allCollisionSegments();

describe("collision", () => {
  it("pushes a circle out of a wall", () => {
    const p = resolveCircle([13, 5], 0.3, segments);
    const minD = Math.min(...segments.map((s) => distanceToSegment(p, s)));
    expect(minD).toBeGreaterThanOrEqual(0.3 - 1e-3);
  });

  it("never penetrates a wall across 10,000 random moves", () => {
    const rnd = mulberry32(42);
    const pos: [number, number] = [SPAWN.at[0], SPAWN.at[1]];
    let cur = pos;
    for (let i = 0; i < 10_000; i++) {
      const ang = rnd() * Math.PI * 2;
      const len = rnd() * 0.6;
      cur = moveCircle(cur, [Math.cos(ang) * len, Math.sin(ang) * len], PLAYER_RADIUS, segments);
      for (const s of segments) {
        const d = distanceToSegment(cur, s);
        if (d < PLAYER_RADIUS - 1e-3) throw new Error(`penetration at step ${i}: ${cur} vs ${s.a}→${s.b} (${d})`);
      }
    }
  });

  it("slides along a wall instead of stopping", () => {
    // Walking diagonally into the east façade north of the door should slide north.
    const start: [number, number] = [13.5, 4];
    const next = moveCircle(start, [-1, 1], PLAYER_RADIUS, segments);
    expect(next[1]).toBeGreaterThan(start[1] + 0.5);
    expect(next[0]).toBeGreaterThanOrEqual(13 + PLAYER_RADIUS - 1e-3);
  });

  it("line of sight is blocked by walls and clear through openings", () => {
    expect(lineOfSight([8, -1], [-2, -1], PLAYER_RADIUS, segments)).toBe(true); // through the lobby→hall door, south of the table
    expect(lineOfSight([8, 4], [-2, 4], PLAYER_RADIUS, segments)).toBe(false); // through the spine wall
  });
});

describe("jumping", () => {
  /** Walk `seconds` in the direction `yaw`, optionally holding the jump key. */
  const run = (at: [number, number], yaw: number, jump: boolean, seconds = 2.5) => {
    const p = makePlayer([...at] as [number, number], yaw, 0);
    const input = makeInput();
    input.forward = 1;
    input.jump = jump;
    let apex = 0;
    for (let t = 0; t < seconds * 60; t++) {
      stepPlayer(p, input, 1 / 60, PLAYER_RADIUS, segments);
      apex = Math.max(apex, p.y);
    }
    return { p, apex };
  };

  // forwardOf(yaw) = (−sin, −cos): π faces +Z (north), π/2 faces −X (west).
  const NORTH = Math.PI;
  const WEST = Math.PI / 2;

  it("clears the 1.1 m terrace wall with room to spare", () => {
    const { p, apex } = run([5, 19], NORTH, true);
    expect(apex).toBeGreaterThan(1.1 + 0.2);
    expect(p.pos[1]).toBeGreaterThan(22.2 + PLAYER_RADIUS);
  });

  it("is stopped by the same wall on foot", () => {
    const { p, apex } = run([5, 19], NORTH, false);
    expect(apex).toBe(0);
    expect(p.pos[1]).toBeLessThan(22.2 - PLAYER_RADIUS + 1e-3);
  });

  it("never clears a full-height wall", () => {
    const { p } = run([15, 5], WEST, true);
    expect(p.pos[0]).toBeGreaterThanOrEqual(13 + PLAYER_RADIUS - 1e-3);
  });

  it("lands back on the ground", () => {
    const { p } = run([5, 0], NORTH, false, 0.1);
    expect(p.y).toBe(0);
    expect(p.vy).toBe(0);
  });

  describe("onto and over the low walls", () => {
    const surface = (x: number, z: number) => Math.max(0, standTop(x, z, groundHeight) - walkHeight(x, z));
    /** Walk with the jump key held for `seconds`, then stand still for a moment. */
    const hop = (at: [number, number], yaw: number, seconds: number) => {
      const p = makePlayer([...at] as [number, number], yaw, 0);
      const input = makeInput();
      input.forward = 1;
      input.jump = true;
      for (let t = 0; t < seconds * 60; t++) stepPlayer(p, input, 1 / 60, PLAYER_RADIUS, segments, canStand, surface);
      input.forward = 0;
      input.jump = false;
      for (let t = 0; t < 60; t++) stepPlayer(p, input, 1 / 60, PLAYER_RADIUS, segments, canStand, surface);
      return p;
    };

    it("clears the terrace parapet onto the north shore", () => {
      const p = hop([-18, 12], NORTH, 1.2);
      expect(p.pos[1]).toBeGreaterThan(14 + PLAYER_RADIUS);
    });

    it("clears the sea wall from the gravel onto the rocks", () => {
      const p = hop([-11.5, 20], WEST, 1.0);
      expect(p.pos[0]).toBeLessThan(-14.2 - PLAYER_RADIUS);
    });

    it("stands on the sea wall's cap when the jump lands on it", () => {
      // Half a second of walking lands the visitor on the 1.2 m-wide wall.
      const p = makePlayer([-11.9, 20], WEST, 0);
      const input = makeInput();
      input.forward = 1;
      input.jump = true;
      for (let t = 0; t < 12; t++) stepPlayer(p, input, 1 / 60, PLAYER_RADIUS, segments, canStand, surface);
      input.forward = 0;
      input.jump = false;
      for (let t = 0; t < 90; t++) stepPlayer(p, input, 1 / 60, PLAYER_RADIUS, segments, canStand, surface);
      expect(p.pos[0]).toBeLessThan(-13);
      expect(p.pos[0]).toBeGreaterThan(-14.2);
      expect(p.y).toBeCloseTo(SEA_WALL_TOP, 3);
      expect(p.vy).toBe(0);
    });

    it("still keeps a visitor on foot behind the parapet", () => {
      const p = makePlayer([-18, 12], NORTH, 0);
      const input = makeInput();
      input.forward = 1;
      for (let t = 0; t < 120; t++) stepPlayer(p, input, 1 / 60, PLAYER_RADIUS, segments, canStand, surface);
      expect(p.pos[1]).toBeLessThan(14 - PLAYER_RADIUS + 1e-3);
      expect(p.y).toBe(0);
    });

    it("reports the table, a planter and a garden wall as things to stand on", () => {
      expect(standTop(0, 2.0, groundHeight)).toBe(0.76);
      expect(standTop(19.5, 6.5, groundHeight)).toBeCloseTo(groundHeight(19.5, 6.5) + 0.7);
      expect(standTop(18, 14.7, groundHeight)).toBeCloseTo(groundHeight(18, 14.7) + 0.96);
      expect(standTop(0, 0, groundHeight)).toBe(-Infinity);
    });
  });
});

describe("the island's edge", () => {
  /** Walk `seconds` in the direction `yaw`, held against the ground predicate. */
  const walk = (at: [number, number], yaw: number, seconds: number) => {
    const p = makePlayer([...at] as [number, number], yaw, 0);
    const input = makeInput();
    input.forward = 1;
    for (let t = 0; t < seconds * 60; t++) stepPlayer(p, input, 1 / 60, PLAYER_RADIUS, segments, canStand);
    return p;
  };
  // forwardOf(yaw) = (−sin, −cos): π faces +Z, π/2 faces −X, −π/2 faces +X.
  const NORTH = Math.PI, WEST = Math.PI / 2, EAST = -Math.PI / 2;

  it("stands on the terrace and the hills, not on the water", () => {
    expect(canStand(5, 0)).toBe(true); // courtyard
    expect(canStand(40, 60)).toBe(true); // north-east hills, well past the old fence
    expect(canStand(70, 0)).toBe(true); // east, past the old x = 60 wall
    expect(canStand(-16, 10)).toBe(true); // the rocks below the sea wall
    expect(canStand(-40, 10)).toBe(false); // the bay
    expect(groundHeight(-40, 10)).toBeLessThan(shoreLevel());
  });

  it("keeps the visitor inside the detailed mesh", () => {
    const [x0, z0, x1, z1] = ISLAND;
    expect(canStand(x1 - 1, 0)).toBe(false);
    expect(canStand(x0 + 1, 0)).toBe(false);
    expect(canStand(5, z1 - 1)).toBe(false);
    expect(canStand(5, z0 + 1)).toBe(false);
  });

  it("opens the hills the old fence closed off", () => {
    // North past z = 40 and east past x = 60: both were invisible walls.
    expect(walk([5, 30], NORTH, 4).pos[1]).toBeGreaterThan(45);
    expect(walk([50, 0], EAST, 4).pos[0]).toBeGreaterThan(70);
  });

  it("stops at the water's edge and never stands in the sea", () => {
    // From the rocks north of the sea wall, walking west into the bay.
    const p = walk([-14, 45], WEST, 6);
    expect(p.pos[0]).toBeLessThan(-14); // it did get onto the shore
    expect(canStand(p.pos[0], p.pos[1])).toBe(true);
    expect(groundHeight(p.pos[0], p.pos[1])).toBeGreaterThan(shoreLevel());
  });

  it("slides along the coast rather than sticking to it", () => {
    // Pushed north-west at the waterline, the blocked axis gives and the other keeps going.
    const p = makePlayer([-20, 40], (-3 * Math.PI) / 4, 0);
    const input = makeInput();
    input.forward = 1;
    for (let t = 0; t < 240; t++) stepPlayer(p, input, 1 / 60, PLAYER_RADIUS, segments, canStand);
    expect(Math.hypot(p.pos[0] + 20, p.pos[1] - 40)).toBeGreaterThan(5);
    expect(canStand(p.pos[0], p.pos[1])).toBe(true);
  });

  it("the sea wall still holds: no walking off the terrace onto the rocks", () => {
    const p = walk([-11, 20], WEST, 3);
    expect(p.pos[0]).toBeGreaterThanOrEqual(-13 + PLAYER_RADIUS - 1e-3);
  });
});

describe("the jetty path", () => {
  // forwardOf(yaw) = (−sin, −cos), so yaw 0 faces −Z: south, down the path.
  const SOUTH = 0;

  it("is worn into the ground from the terrace's corner to the head of the dock", () => {
    for (let z = -14; z >= DOCK.z; z -= 0.5) {
      expect(pathMask(DOCK_PATH_X, z), `gravel at z=${z}`).toBeLessThan(0.5);
    }
  });

  it("stays on ground a visitor can stand on, clear of the sea wall", () => {
    for (let z = -14; z >= DOCK.z; z -= 0.5) {
      expect(canStand(DOCK_PATH_X, z), `standable at z=${z}`).toBe(true);
      const gap = Math.min(...segments.map((s) => distanceToSegment([DOCK_PATH_X, z], s)));
      expect(gap, `walls at z=${z}`).toBeGreaterThan(PLAYER_RADIUS);
    }
  });

  it("carries a visitor from the terrace onto the dock", () => {
    const p = makePlayer([DOCK_PATH_X, -12], SOUTH, 0);
    const input = makeInput();
    input.forward = 1;
    let reachedDock = false;
    for (let t = 0; t < 6 * 60; t++) {
      stepPlayer(p, input, 1 / 60, PLAYER_RADIUS, segments, canStand);
      if (onDock(p.pos[0], p.pos[1])) reachedDock = true;
    }
    expect(reachedDock).toBe(true);
    expect(p.pos[1]).toBeLessThan(DOCK.z); // walked the whole way down, not stopped short
  });

  it("the garden wall south of the terrace no longer crosses it", () => {
    const wall = props.find((q) => q.id === "terrace-wall-s")!;
    const halfLength = Number(wall.params!.length) / 2;
    expect(wall.at[0] - halfLength).toBeGreaterThan(DOCK_PATH_X + 1.5);
  });
});
