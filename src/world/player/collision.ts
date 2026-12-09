import type { Segment, Vec2 } from "../layout";

/**
 * Circle-vs-segment collision on the ground plane. Pure functions; nothing is
 * allocated in the hot path beyond the returned tuple.
 *
 * `clearance` is how high the circle's feet are off the ground. A segment
 * carrying a `height` stops mattering once the feet are above it, which is
 * what lets a jump clear the garden walls. Segments without a height are
 * walls: no clearance ever passes them.
 */

/** True when a segment still blocks a circle whose feet are `clearance` up. */
function blocks(s: Segment, clearance: number): boolean {
  return s.height === undefined || clearance < s.height;
}

export function closestPointOnSegment(p: Vec2, s: Segment, out: Vec2): Vec2 {
  const ax = s.a[0], az = s.a[1];
  const bx = s.b[0], bz = s.b[1];
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  let t = len2 > 0 ? ((p[0] - ax) * dx + (p[1] - az) * dz) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  out[0] = ax + dx * t;
  out[1] = az + dz * t;
  return out;
}

export function distanceToSegment(p: Vec2, s: Segment): number {
  const c = closestPointOnSegment(p, s, [0, 0]);
  const dx = p[0] - c[0], dz = p[1] - c[1];
  return Math.sqrt(dx * dx + dz * dz);
}

/**
 * Push a circle out of any segment it overlaps. A few iterations resolve
 * corners. Mutates and returns `pos`.
 */
export function resolveCircle(
  pos: Vec2,
  radius: number,
  segments: Segment[],
  iterations = 3,
  clearance = 0,
): Vec2 {
  const c: Vec2 = [0, 0];
  for (let it = 0; it < iterations; it++) {
    let moved = false;
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i]!;
      if (!blocks(s, clearance)) continue;
      closestPointOnSegment(pos, s, c);
      let nx = pos[0] - c[0];
      let nz = pos[1] - c[1];
      const d2 = nx * nx + nz * nz;
      if (d2 >= radius * radius) continue;
      let d = Math.sqrt(d2);
      if (d < 1e-6) {
        // Centre exactly on the wall: push along the wall's normal.
        const wx = s.b[0] - s.a[0], wz = s.b[1] - s.a[1];
        const wl = Math.hypot(wx, wz) || 1;
        nx = -wz / wl;
        nz = wx / wl;
        d = 1e-6;
      } else {
        nx /= d;
        nz /= d;
      }
      const push = radius - d + 1e-4;
      pos[0] += nx * push;
      pos[1] += nz * push;
      moved = true;
    }
    if (!moved) break;
  }
  return pos;
}

/**
 * Move a circle by `delta` in small sub-steps so it slides along walls and
 * never tunnels. Returns the new position (a new tuple).
 */
export function moveCircle(
  pos: Vec2,
  delta: Vec2,
  radius: number,
  segments: Segment[],
  clearance = 0,
): Vec2 {
  const out: Vec2 = [pos[0], pos[1]];
  const dist = Math.hypot(delta[0], delta[1]);
  if (dist === 0) return resolveCircle(out, radius, segments, 3, clearance);
  const maxStep = radius * 0.5;
  const steps = Math.max(1, Math.ceil(dist / maxStep));
  const sx = delta[0] / steps, sz = delta[1] / steps;
  for (let i = 0; i < steps; i++) {
    out[0] += sx;
    out[1] += sz;
    resolveCircle(out, radius, segments, 3, clearance);
  }
  return out;
}

function orient(ax: number, az: number, bx: number, bz: number, cx: number, cz: number) {
  return (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
}

/** True if segments p–q and r–s intersect (including touching). */
export function segmentsIntersect(p: Vec2, q: Vec2, r: Vec2, s: Vec2): boolean {
  const o1 = orient(p[0], p[1], q[0], q[1], r[0], r[1]);
  const o2 = orient(p[0], p[1], q[0], q[1], s[0], s[1]);
  const o3 = orient(r[0], r[1], s[0], s[1], p[0], p[1]);
  const o4 = orient(r[0], r[1], s[0], s[1], q[0], q[1]);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return true;
  const on = (a: Vec2, b: Vec2, c: Vec2) =>
    Math.min(a[0], b[0]) - 1e-9 <= c[0] && c[0] <= Math.max(a[0], b[0]) + 1e-9 &&
    Math.min(a[1], b[1]) - 1e-9 <= c[1] && c[1] <= Math.max(a[1], b[1]) + 1e-9;
  if (o1 === 0 && on(p, q, r)) return true;
  if (o2 === 0 && on(p, q, s)) return true;
  if (o3 === 0 && on(r, s, p)) return true;
  if (o4 === 0 && on(r, s, q)) return true;
  return false;
}

/** Minimum distance between two segments. */
export function segmentDistance(a: Segment, b: Segment): number {
  if (segmentsIntersect(a.a, a.b, b.a, b.b)) return 0;
  return Math.min(
    distanceToSegment(a.a, b),
    distanceToSegment(a.b, b),
    distanceToSegment(b.a, a),
    distanceToSegment(b.b, a),
  );
}

/** Can a circle of `radius` travel in a straight line from a to b? */
export function lineOfSight(a: Vec2, b: Vec2, radius: number, segments: Segment[]): boolean {
  const path: Segment = { a, b };
  for (let i = 0; i < segments.length; i++) {
    if (segmentDistance(path, segments[i]!) < radius) return false;
  }
  return true;
}
