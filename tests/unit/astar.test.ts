import { describe, expect, it } from "vitest";
import { allCollisionSegments, collisionPolygons, PLAYER_RADIUS, rooms, SPAWN, TERRACE_OPENING, WALK_BOUNDS } from "@/world/layout";
import { buildNavGrid, findPath, isWalkable } from "@/world/player/astar";
import { lineOfSight } from "@/world/player/collision";

const segments = allCollisionSegments();
const grid = buildNavGrid(segments, WALK_BOUNDS, PLAYER_RADIUS, 0.25, collisionPolygons());

describe("A*", () => {
  it("every room is reachable from the spawn point", () => {
    for (const r of rooms) {
      if (r.id === "outside") continue;
      const [x0, z0, x1, z1] = r.bounds;
      const centre: [number, number] = [(x0 + x1) / 2, (z0 + z1) / 2];
      const path = findPath(grid, SPAWN.at, centre);
      expect(path, `no path to ${r.id}`).not.toBeNull();
      expect(path!.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("no path leg crosses a wall", () => {
    const targets: Array<[number, number]> = [[-6.5, 12], [-6.5, -12], [6.5, 10], [6.5, -10], [-20, 0], [-6.5, 0]];
    for (const t of targets) {
      const path = findPath(grid, SPAWN.at, t)!;
      for (let i = 1; i < path.length; i++) {
        expect(lineOfSight(path[i - 1]!, path[i]!, PLAYER_RADIUS - 0.06, segments), `leg ${i} to ${t}`).toBe(true);
      }
    }
  });

  it("walls, solid props and the sea are not walkable; rooms are", () => {
    expect(isWalkable(grid, 13, 5)).toBe(false);
    expect(isWalkable(grid, 0, 1.2)).toBe(false); // inside the courtyard's stone table
    expect(isWalkable(grid, 0, -3.8)).toBe(false); // inside the olive's planter
    expect(isWalkable(grid, 0, 10.5)).toBe(true); // the arch between reading and screening
    expect(isWalkable(grid, 0, -10.5)).toBe(true); // the arch between athletics and the workshop
    expect(isWalkable(grid, -6.5, 0)).toBe(true); // the living-room arch
    expect(isWalkable(grid, 3, 4)).toBe(true); // the courtyard
    expect(isWalkable(grid, -9.75, 10.5)).toBe(true); // the reading room
    // The terrace's south side: parapet along most of it, open in the corner
    // by the villa where the hillside comes up to meet the deck.
    expect(isWalkable(grid, -18, -14)).toBe(false); // the parapet
    expect(isWalkable(grid, (TERRACE_OPENING[0] + TERRACE_OPENING[1]) / 2, -14)).toBe(true); // the way out
    expect(isWalkable(grid, 30, 0)).toBe(true);
    expect(isWalkable(grid, -20, 0)).toBe(true);
  });

  it("smoothing keeps direct paths short", () => {
    const path = findPath(grid, [40, 0], [20, 0])!;
    expect(path.length).toBeLessThanOrEqual(3);
  });
});
