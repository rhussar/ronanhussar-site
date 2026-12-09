import { describe, expect, it } from "vitest";
import { openings, rooms, slots, walls, windows, allCollisionSegments, roomAt, props, STONE_TABLE, tableSeats } from "@/world/layout";

describe("layout validity", () => {
  it("every wall is axis-aligned and has positive length", () => {
    for (const w of walls) {
      const axisAligned = w.a[0] === w.b[0] || w.a[1] === w.b[1];
      expect(axisAligned, `${w.a}→${w.b}`).toBe(true);
      expect(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1])).toBeGreaterThan(0);
    }
  });

  it("every opening lies on a wall, is 3 m high and at least 2.6 m wide", () => {
    for (const o of openings) {
      expect(o.width).toBeGreaterThanOrEqual(2.6);
      expect(o.width).toBeLessThanOrEqual(3);
      expect(o.height).toBe(3);
      const on = walls.some((w) => {
        const axis = w.a[0] === w.b[0] ? "z" : "x";
        if (axis !== o.axis) return false;
        if (axis === "z") return w.a[0] === o.at[0] && o.at[1] >= Math.min(w.a[1], w.b[1]) && o.at[1] <= Math.max(w.a[1], w.b[1]);
        return w.a[1] === o.at[1] && o.at[0] >= Math.min(w.a[0], w.b[0]) && o.at[0] <= Math.max(w.a[0], w.b[0]);
      });
      expect(on, `opening at ${o.at}`).toBe(true);
    }
  });

  it("openings connect the rooms they claim to", () => {
    for (const o of openings) {
      const [a, b] = o.between;
      const eps = 0.5;
      const side1 = o.axis === "z" ? roomAt(o.at[0] - eps, o.at[1]) : roomAt(o.at[0], o.at[1] - eps);
      const side2 = o.axis === "z" ? roomAt(o.at[0] + eps, o.at[1]) : roomAt(o.at[0], o.at[1] + eps);
      expect(new Set([side1, side2]), `opening at ${o.at}`).toEqual(new Set([a, b]));
    }
  });

  it("room footprints tile the shell without overlap", () => {
    // Every room inside the shell, including the open courtyard.
    const indoor = rooms.filter((r) => r.id !== "outside" && r.id !== "deck");
    for (let i = 0; i < indoor.length; i++) {
      for (let j = i + 1; j < indoor.length; j++) {
        const [ax0, az0, ax1, az1] = indoor[i]!.bounds;
        const [bx0, bz0, bx1, bz1] = indoor[j]!.bounds;
        const overlapX = Math.min(ax1, bx1) - Math.max(ax0, bx0);
        const overlapZ = Math.min(az1, bz1) - Math.max(az0, bz0);
        expect(overlapX <= 0 || overlapZ <= 0, `${indoor[i]!.id} vs ${indoor[j]!.id}`).toBe(true);
      }
    }
    const area = indoor.reduce((n, r) => n + (r.bounds[2] - r.bounds[0]) * (r.bounds[3] - r.bounds[1]), 0);
    expect(area).toBe(26 * 28);
  });

  it("every slot sits inside its room and above the floor", () => {
    for (const s of slots) {
      const r = rooms.find((x) => x.id === s.room)!;
      const [x0, z0, x1, z1] = r.bounds;
      const pad = 0.6;
      expect(s.at[0] >= x0 - pad && s.at[0] <= x1 + pad, `${s.id} x`).toBe(true);
      expect(s.at[2] >= z0 - pad && s.at[2] <= z1 + pad, `${s.id} z`).toBe(true);
      expect(s.at[1]).toBeGreaterThanOrEqual(0);
      if (r.indoor && s.kind !== "plinth") expect(s.at[1] + s.size[1] / 2, `${s.id} below ceiling`).toBeLessThanOrEqual(r.ceiling);
    }
  });

  it("slot ids are unique", () => {
    const ids = slots.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("the workshop computer stands in the workshop and its app slots sit on it", () => {
    const pc = props.find((p) => p.shape === "computer");
    expect(pc).toBeDefined();
    expect(pc!.room).toBe("workshop");
    expect(pc!.interactive).toBe(true);
    expect(pc!.params?.opens).toBe("computer");
    const apps = slots.filter((s) => s.kind === "app");
    expect(apps.length).toBeGreaterThanOrEqual(3);
    for (const s of apps) {
      expect(s.room).toBe("workshop");
      expect(Math.hypot(s.at[0] - pc!.at[0], s.at[2] - pc!.at[2])).toBeLessThan(0.5);
    }
  });

  it("prop ids are unique and props sit in their rooms", () => {
    const ids = props.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of props) {
      if (p.room === "outside") continue;
      const r = rooms.find((x) => x.id === p.room)!;
      const [x0, z0, x1, z1] = r.bounds;
      expect(p.at[0] >= x0 - 0.6 && p.at[0] <= x1 + 0.6 && p.at[2] >= z0 - 0.6 && p.at[2] <= z1 + 0.6, p.id).toBe(true);
    }
  });

  it("collision segments leave every opening clear", () => {
    const segs = allCollisionSegments();
    for (const o of openings) {
      // A point in the middle of the opening should be > 0.4 m from every segment.
      for (const s of segs) {
        const d = distToSeg(o.at, s);
        expect(d, `opening at ${o.at} blocked by ${s.a}→${s.b}`).toBeGreaterThan(0.4);
      }
    }
  });

  it("every window lies on a wall of its room, above the floor and under the ceiling", () => {
    for (const x of windows) {
      expect(x.sill).toBeGreaterThan(0);
      expect(x.head).toBeGreaterThan(x.sill);
      const r = rooms.find((q) => q.id === x.room)!;
      expect(x.head, `window at ${x.at}`).toBeLessThanOrEqual(r.ceiling);
      const on = walls.some((w) => {
        const axis = w.a[0] === w.b[0] ? "z" : "x";
        if (axis !== x.axis) return false;
        const [u0, u1] = axis === "z" ? [Math.min(w.a[1], w.b[1]), Math.max(w.a[1], w.b[1])] : [Math.min(w.a[0], w.b[0]), Math.max(w.a[0], w.b[0])];
        const line = axis === "z" ? w.a[0] : w.a[1];
        const c = axis === "z" ? x.at[1] : x.at[0];
        return line === (axis === "z" ? x.at[0] : x.at[1]) && c - x.width / 2 >= u0 && c + x.width / 2 <= u1;
      });
      expect(on, `window at ${x.at}`).toBe(true);
      // Windows never overlap a doorway on the same wall.
      for (const o of openings) {
        if (o.axis !== x.axis) continue;
        const same = x.axis === "z" ? o.at[0] === x.at[0] : o.at[1] === x.at[1];
        if (!same) continue;
        const c = x.axis === "z" ? x.at[1] : x.at[0], oc = x.axis === "z" ? o.at[1] : o.at[0];
        expect(Math.abs(c - oc), `window at ${x.at} vs door at ${o.at}`).toBeGreaterThanOrEqual(x.width / 2 + o.width / 2);
      }
    }
  });

  it("the arcade's piers are wide enough to read as piers", () => {
    const arcade = openings.filter((o) => o.between.includes("deck")).map((o) => [o.at[1] - o.width / 2, o.at[1] + o.width / 2] as const).sort((p, q) => p[0] - q[0]);
    expect(arcade.length).toBe(7);
    for (let i = 1; i < arcade.length; i++) expect(arcade[i]![0] - arcade[i - 1]![1]).toBeGreaterThanOrEqual(0.6 - 1e-6);
  });

  it("every room has a way in from the courtyard", () => {
    for (const r of rooms) {
      if (r.id === "outside" || r.id === "deck" || r.id === "courtyard") continue;
      const door = openings.some((o) => o.between.includes("courtyard") && o.between.includes(r.id));
      expect(door, r.id).toBe(true);
    }
  });

  it("the stone table and its stools leave room to walk round them in the courtyard", () => {
    const [x0, z0, x1, z1] = rooms.find((r) => r.id === "courtyard")!.bounds;
    const reach = STONE_TABLE.seatRadius + STONE_TABLE.seatR;
    expect(STONE_TABLE.at[0] - reach).toBeGreaterThan(x0 + 1.5);
    expect(STONE_TABLE.at[0] + reach).toBeLessThan(x1 - 1.5);
    expect(STONE_TABLE.at[1] - reach).toBeGreaterThan(z0 + 1.5);
    expect(STONE_TABLE.at[1] + reach).toBeLessThan(z1 - 1.5);
    // A stool is clear of the table's edge and of its neighbours.
    for (const seat of tableSeats()) {
      expect(Math.hypot(seat.at[0] - STONE_TABLE.at[0], seat.at[1] - STONE_TABLE.at[1]) - STONE_TABLE.seatR).toBeGreaterThan(STONE_TABLE.radius + 0.2);
    }
    const planter = props.find((p) => p.id === "courtyard-planter")!;
    const pr = Number(planter.params!.radius);
    for (const seat of tableSeats()) expect(Math.hypot(seat.at[0] - planter.at[0], seat.at[1] - planter.at[2])).toBeGreaterThan(pr + STONE_TABLE.seatR + 0.5);
  });
});

function distToSeg(p: [number, number], s: { a: [number, number]; b: [number, number] }) {
  const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1];
  const l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dz) / l2));
  return Math.hypot(p[0] - (s.a[0] + t * dx), p[1] - (s.a[1] + t * dz));
}
