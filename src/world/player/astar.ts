import type { Segment, Vec2 } from "../layout";
import { distanceToSegment, lineOfSight } from "./collision";

/**
 * A* on a 0.25 m grid with line-of-sight smoothing. The grid is built once
 * from the collision segments; cells closer than the player radius (plus a
 * small margin) to any segment are blocked.
 */

export interface NavGrid {
  cell: number;
  minX: number;
  minZ: number;
  cols: number;
  rows: number;
  blocked: Uint8Array;
  radius: number;
  segments: Segment[];
}

function pointInPolygon(x: number, z: number, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!;
    const [xj, zj] = poly[j]!;
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function buildNavGrid(
  segments: Segment[],
  bounds: [number, number, number, number],
  radius: number,
  cell = 0.25,
  polygons: Vec2[][] = [],
): NavGrid {
  const [minX, minZ, maxX, maxZ] = bounds;
  const cols = Math.ceil((maxX - minX) / cell);
  const rows = Math.ceil((maxZ - minZ) / cell);
  const blocked = new Uint8Array(cols * rows);
  const clearance = radius + 0.05;
  // Bucket segments by a coarse grid to keep this fast on the main thread.
  const p: Vec2 = [0, 0];
  for (let r = 0; r < rows; r++) {
    p[1] = minZ + (r + 0.5) * cell;
    for (let c = 0; c < cols; c++) {
      p[0] = minX + (c + 0.5) * cell;
      let b = 0;
      for (let k = 0; k < polygons.length && !b; k++) if (pointInPolygon(p[0], p[1], polygons[k]!)) b = 1;
      for (let i = 0; i < segments.length && !b; i++) {
        const s = segments[i]!;
        // Cheap reject: bounding box of the segment inflated by clearance.
        if (p[0] < Math.min(s.a[0], s.b[0]) - clearance || p[0] > Math.max(s.a[0], s.b[0]) + clearance) continue;
        if (p[1] < Math.min(s.a[1], s.b[1]) - clearance || p[1] > Math.max(s.a[1], s.b[1]) + clearance) continue;
        if (distanceToSegment(p, s) < clearance) {
          b = 1;
          break;
        }
      }
      blocked[r * cols + c] = b;
    }
  }
  return { cell, minX, minZ, cols, rows, blocked, radius, segments };
}

export function toCell(g: NavGrid, x: number, z: number): [number, number] {
  return [
    Math.min(g.cols - 1, Math.max(0, Math.floor((x - g.minX) / g.cell))),
    Math.min(g.rows - 1, Math.max(0, Math.floor((z - g.minZ) / g.cell))),
  ];
}

export function toWorld(g: NavGrid, c: number, r: number): Vec2 {
  return [g.minX + (c + 0.5) * g.cell, g.minZ + (r + 0.5) * g.cell];
}

export function isWalkable(g: NavGrid, x: number, z: number): boolean {
  const [c, r] = toCell(g, x, z);
  return g.blocked[r * g.cols + c] === 0;
}

/** Nearest walkable cell within `maxDist` metres (spiral search). */
export function nearestWalkable(g: NavGrid, x: number, z: number, maxDist = 1.5): [number, number] | null {
  const [c0, r0] = toCell(g, x, z);
  const maxRing = Math.ceil(maxDist / g.cell);
  if (g.blocked[r0 * g.cols + c0] === 0) return [c0, r0];
  for (let ring = 1; ring <= maxRing; ring++) {
    let best: [number, number] | null = null;
    let bestD = Infinity;
    for (let dr = -ring; dr <= ring; dr++) {
      for (let dc = -ring; dc <= ring; dc++) {
        if (Math.abs(dr) !== ring && Math.abs(dc) !== ring) continue;
        const c = c0 + dc, r = r0 + dr;
        if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) continue;
        if (g.blocked[r * g.cols + c] !== 0) continue;
        const d = dr * dr + dc * dc;
        if (d < bestD) {
          bestD = d;
          best = [c, r];
        }
      }
    }
    if (best) return best;
  }
  return null;
}

class MinHeap {
  keys: number[] = [];
  vals: number[] = [];
  get size() {
    return this.keys.length;
  }
  push(k: number, v: number) {
    const ks = this.keys, vs = this.vals;
    ks.push(k);
    vs.push(v);
    let i = ks.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (ks[p]! <= ks[i]!) break;
      [ks[p], ks[i]] = [ks[i]!, ks[p]!];
      [vs[p], vs[i]] = [vs[i]!, vs[p]!];
      i = p;
    }
  }
  pop(): number {
    const ks = this.keys, vs = this.vals;
    const top = vs[0]!;
    const lk = ks.pop()!, lv = vs.pop()!;
    if (ks.length > 0) {
      ks[0] = lk;
      vs[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < ks.length && ks[l]! < ks[m]!) m = l;
        if (r < ks.length && ks[r]! < ks[m]!) m = r;
        if (m === i) break;
        [ks[m], ks[i]] = [ks[i]!, ks[m]!];
        [vs[m], vs[i]] = [vs[i]!, vs[m]!];
        i = m;
      }
    }
    return top;
  }
}

const DIRS: Array<[number, number, number]> = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];

/**
 * Grid A* (8-neighbour, no corner cutting) from world `from` to world `to`.
 * Returns a list of world points including both ends, or null.
 */
export function findPath(g: NavGrid, from: Vec2, to: Vec2, maxNodes = 200_000): Vec2[] | null {
  const start = nearestWalkable(g, from[0], from[1], 1.0);
  const goal = nearestWalkable(g, to[0], to[1], 1.5);
  if (!start || !goal) return null;
  const [sc, sr] = start;
  const [gc, gr] = goal;
  const N = g.cols * g.rows;
  const gScore = new Float32Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const heap = new MinHeap();
  const sIdx = sr * g.cols + sc;
  const gIdx = gr * g.cols + gc;
  gScore[sIdx] = 0;
  heap.push(Math.hypot(gc - sc, gr - sr), sIdx);
  let expanded = 0;
  while (heap.size > 0 && expanded < maxNodes) {
    const cur = heap.pop();
    if (cur === gIdx) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    expanded++;
    const cc = cur % g.cols, cr = (cur - cc) / g.cols;
    for (let i = 0; i < 8; i++) {
      const [dc, dr, cost] = DIRS[i]!;
      const nc = cc + dc, nr = cr + dr;
      if (nc < 0 || nr < 0 || nc >= g.cols || nr >= g.rows) continue;
      const nIdx = nr * g.cols + nc;
      if (g.blocked[nIdx] || closed[nIdx]) continue;
      // No corner cutting: both orthogonal neighbours must be free.
      if (dc !== 0 && dr !== 0) {
        if (g.blocked[cr * g.cols + nc] || g.blocked[nr * g.cols + cc]) continue;
      }
      const tentative = gScore[cur]! + cost;
      if (tentative < gScore[nIdx]!) {
        gScore[nIdx] = tentative;
        came[nIdx] = cur;
        const h = Math.hypot(gc - nc, gr - nr);
        heap.push(tentative + h, nIdx);
      }
    }
  }
  if (came[gIdx] === -1 && gIdx !== sIdx) return null;
  const cells: number[] = [];
  for (let i = gIdx; i !== -1; i = came[i]!) {
    cells.push(i);
    if (i === sIdx) break;
  }
  cells.reverse();
  const pts: Vec2[] = cells.map((i) => {
    const c = i % g.cols;
    return toWorld(g, c, (i - c) / g.cols);
  });
  // Use the exact requested endpoints when they are walkable.
  if (isWalkable(g, from[0], from[1])) pts[0] = [from[0], from[1]];
  if (isWalkable(g, to[0], to[1])) pts[pts.length - 1] = [to[0], to[1]];
  return smoothPath(pts, g.radius, g.segments);
}

/** Greedy line-of-sight smoothing: skip every point that can be seen past. */
export function smoothPath(pts: Vec2[], radius: number, segments: Segment[]): Vec2[] {
  if (pts.length <= 2) return pts;
  const out: Vec2[] = [pts[0]!];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !lineOfSight(pts[i]!, pts[j]!, radius, segments)) j--;
    out.push(pts[j]!);
    i = j;
  }
  return out;
}

export function pathLength(pts: Vec2[]): number {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  return l;
}
