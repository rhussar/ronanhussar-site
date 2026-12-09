import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  DOOR, PARAPET_H, PERGOLA, PERGOLA_H, STONE_TABLE, TERRACE_OPENING, tableSeats, WALL_T, openings, roomById, rooms, walls, windows,
  type Room, type Wall,
} from "../layout";
import type { MaterialKey } from "./materials";
import { mulberry32 } from "./flora";
import { STONE_TILE_M } from "./textures";
import { worldPlanarUVs } from "./uv";

/**
 * Turns `layout.ts` into geometry, merged per room and material. Pure: given
 * materials, returns a Group. Hot reload recreates it.
 *
 * The villa reads as a Cycladic house: dry-stone perimeter walls carrying
 * thin white roof slabs that overhang the walls, white plaster inside and
 * around the courtyard, timber-and-reed ceilings under the slabs, shuttered
 * windows on white sills, a deep porch on stone piers at the entrance with an
 * arched stone portal and a pair of blue doors standing open, a courtyard
 * and a sea terrace paved in grey flags with white joints, a whitewashed
 * parapet along the terrace and a timber pergola under a layer of reed.
 */

const _m = new THREE.Matrix4();
/** How far the white roof slabs project past the walls. */
const EAVE = 0.7;
/** Half the perimeter wall thickness (walls are centred on their line). */
const WALL_HALF = WALL_T / 2;
const SLAB_T = 0.32;

function box(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(_m.makeTranslation(x, y, z));
  return g;
}

/**
 * The wall above an arched opening: a plate from `spring` to `top` spanning
 * `u0..u1` along the wall, with a semicircle of radius `r` about `(c, spring)`
 * taken out of its underside. `axis` is the wall's axis; `fixed` its line and
 * `t` its thickness (the plate is centred on the line).
 */
function archSpandrel(axis: "x" | "z", fixed: number, t: number, u0: number, u1: number, c: number, r: number, spring: number, top: number): THREE.BufferGeometry {
  // Along a Z wall the shape's X runs against world Z (see the rotation below).
  const k = axis === "z" ? -1 : 1;
  const sh = new THREE.Shape();
  sh.moveTo(k * u0, spring);
  if (Math.abs(u0 - (c - r)) > 1e-6) sh.lineTo(k * (c - r), spring);
  // Over the arch: for a Z wall the mirrored X flips the sweep direction.
  sh.absarc(k * c, spring, r, k > 0 ? Math.PI : 0, k > 0 ? 0 : Math.PI, k > 0);
  if (Math.abs(u1 - (c + r)) > 1e-6) sh.lineTo(k * u1, spring);
  sh.lineTo(k * u1, top);
  sh.lineTo(k * u0, top);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 20 });
  if (axis === "z") {
    // Shape X → −world Z, extrusion → +world X.
    g.applyMatrix4(_m.makeRotationY(Math.PI / 2));
    g.applyMatrix4(_m.makeTranslation(fixed - t / 2, 0, 0));
  } else {
    g.applyMatrix4(_m.makeTranslation(0, 0, fixed - t / 2));
  }
  return g;
}

/** A hole in a wall: a doorway (to the floor, square or arched) or a window (sill to head). */
interface Cut {
  c: number;
  width: number;
  kind: "door" | "arch" | "window";
  /** Doorway height, or the window's sill and head. */
  top: number;
  sill: number;
}

/**
 * The solid pieces of one wall with its openings and windows taken out.
 * `cutLine` is the wall line the cuts are registered on (a plaster skin sits
 * a little inside its stone wall but is cut on the wall's own line).
 */
/**
 * How far the plaster skin's cuts pull back from the stone's: its cut faces
 * would otherwise lie exactly on the stone reveal and flicker against it.
 * Positive widens the opening; the skin uses a negative value, so the plaster
 * wraps a little way into the reveal and hides the stone edge behind it.
 */
const SKIN_CUT_GROW = -0.012;

function wallPieces(w: Wall, cutLine?: number, grow = 0): THREE.BufferGeometry[] {
  const axis: "x" | "z" = w.a[0] === w.b[0] ? "z" : "x";
  const fixed = axis === "z" ? w.a[0] : w.a[1];
  const line = cutLine ?? fixed;
  const lo = axis === "z" ? Math.min(w.a[1], w.b[1]) : Math.min(w.a[0], w.b[0]);
  const hi = axis === "z" ? Math.max(w.a[1], w.b[1]) : Math.max(w.a[0], w.b[0]);
  const onLine = (o: { at: [number, number]; axis: "x" | "z" }) =>
    o.axis === axis && (axis === "z" ? o.at[0] === line : o.at[1] === line) &&
    (axis === "z" ? o.at[1] : o.at[0]) > lo && (axis === "z" ? o.at[1] : o.at[0]) < hi;
  const cuts: Cut[] = [
    ...openings.filter(onLine).map((o) => ({ c: axis === "z" ? o.at[1] : o.at[0], width: o.width, kind: o.arch ? "arch" as const : "door" as const, top: o.height, sill: 0 })),
    ...windows.filter(onLine).map((o) => ({ c: axis === "z" ? o.at[1] : o.at[0], width: o.width, kind: "window" as const, top: o.head, sill: o.sill })),
  ].sort((p, q) => p.c - q.c);
  const out: THREE.BufferGeometry[] = [];
  const piece = (from: number, to: number, y0: number, y1: number) => {
    const len = to - from;
    if (len <= 1e-4 || y1 - y0 <= 1e-4) return;
    const mid = (from + to) / 2;
    const h = y1 - y0;
    if (axis === "z") out.push(box(w.thickness, h, len, fixed, y0 + h / 2, mid));
    else out.push(box(len, h, w.thickness, mid, y0 + h / 2, fixed));
  };
  let cursor = lo;
  for (const o of cuts) {
    const u0 = o.c - o.width / 2 - grow, u1 = o.c + o.width / 2 + grow;
    piece(cursor, u0, 0, w.height);
    if (o.kind === "window") {
      piece(u0, u1, 0, o.sill - grow);
      piece(u0, u1, o.top + grow, w.height);
    } else if (o.kind === "arch") {
      const r = o.width / 2 + grow;
      out.push(archSpandrel(axis, fixed, w.thickness, u0, u1, o.c, r, o.top - o.width / 2, w.height));
    } else piece(u0, u1, o.top + grow, w.height);
    cursor = u1;
  }
  piece(cursor, hi, 0, w.height);
  return out;
}

/**
 * Terracotta: square clay tiles, each its own shade of the room's floor
 * colour, laid over a pale grout bed. One vertex-coloured geometry.
 */
function terracotta(r: Room): THREE.BufferGeometry {
  const [x0, z0, x1, z1] = r.bounds;
  const size = 0.4, joint = 0.012;
  const rnd = mulberry32(Math.round(x0 * 31 + z0 * 7));
  const base = new THREE.Color(r.floor), c = new THREE.Color();
  const bed = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
  bed.rotateX(-Math.PI / 2);
  bed.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const parts: THREE.BufferGeometry[] = [paint(bed, new THREE.Color("#d8cbb8"))];
  for (let z = z0; z < z1 - 0.01; z += size) {
    for (let x = x0; x < x1 - 0.01; x += size) {
      const w = Math.min(size, x1 - x) - joint, d = Math.min(size, z1 - z) - joint;
      const t = new THREE.PlaneGeometry(w, d);
      t.rotateX(-Math.PI / 2);
      t.translate(x + joint / 2 + w / 2, 0.003, z + joint / 2 + d / 2);
      const k = 0.86 + rnd() * 0.24;
      c.copy(base).multiplyScalar(k).offsetHSL((rnd() - 0.5) * 0.02, 0, 0);
      parts.push(paint(t, c));
    }
  }
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return g;
}

function paint(g: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const n = g.attributes.position!.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([color.r, color.g, color.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

function floorGeometry(r: Room): THREE.BufferGeometry {
  if (r.floorStyle === "terracotta") return terracotta(r);
  const [x0, z0, x1, z1] = r.bounds;
  const w = x1 - x0, d = z1 - z0;
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const color = new THREE.Color(r.floor);
  const n = g.attributes.position!.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([color.r, color.g, color.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

/**
 * Flagstone paving for the open spaces: courses of grey flags of varying
 * size, staggered, over a white bed that shows as the painted joints of a
 * Cycladic courtyard. Each flag carries its own shade so the merged mesh
 * doesn't read as a grid.
 */
function paving(x0: number, z0: number, x1: number, z1: number, seed: number): { flags: THREE.BufferGeometry[]; bed: THREE.BufferGeometry } {
  const rnd = mulberry32(seed);
  const flags: THREE.BufferGeometry[] = [];
  const gap = 0.05, t = 0.035;
  const base = new THREE.Color("#aaa59c");
  const c = new THREE.Color();
  let z = z0;
  while (z < z1 - 0.2) {
    const d = Math.min(z1 - z, 0.55 + rnd() * 0.45);
    let x = x0 - rnd() * 0.6;
    while (x < x1) {
      const w = 0.7 + rnd() * 0.8;
      const fx0 = Math.max(x0, x), fx1 = Math.min(x1, x + w - gap);
      if (fx1 - fx0 > 0.15) {
        const g = box(fx1 - fx0, t, d - gap, (fx0 + fx1) / 2, t / 2, z + (d - gap) / 2);
        c.copy(base).multiplyScalar(0.88 + rnd() * 0.24);
        const n = g.attributes.position!.count;
        const cols = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) cols.set([c.r, c.g, c.b], i * 3);
        g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
        flags.push(g);
      }
      x += w;
    }
    z += d;
  }
  const bed = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
  bed.rotateX(-Math.PI / 2);
  bed.translate((x0 + x1) / 2, 0.002, (z0 + z1) / 2);
  return { flags, bed };
}

function ceilingGeometry(r: Room): THREE.BufferGeometry {
  const [x0, z0, x1, z1] = r.bounds;
  return box(x1 - x0, 0.4, z1 - z0, (x0 + x1) / 2, r.ceiling + 0.2, (z0 + z1) / 2);
}

/**
 * Timber-and-reed ceiling: dark beams across the room's short span with a
 * layer of reed canes laid the other way just under the white ceiling, the
 * way Cycladic houses roof a room.
 */
function beamedCeiling(r: Room): { timber: THREE.BufferGeometry[]; reed: THREE.BufferGeometry[] } {
  const [x0, z0, x1, z1] = r.bounds;
  const w = x1 - x0, d = z1 - z0;
  const timber: THREE.BufferGeometry[] = [];
  const reed: THREE.BufferGeometry[] = [];
  const bw = 0.18, bh = 0.28;
  const y = r.ceiling;
  // Beams span the short way; reeds run along the beams' spacing axis.
  const alongZ = d <= w;
  const span = alongZ ? d : w;
  const run = alongZ ? w : d;
  const n = Math.max(2, Math.round((run - 1.0) / 0.9));
  for (let i = 0; i < n; i++) {
    const u = (alongZ ? x0 : z0) + 0.5 + (i * (run - 1.0)) / (n - 1);
    if (alongZ) timber.push(box(bw, bh, span, u, y - bh / 2, (z0 + z1) / 2));
    else timber.push(box(span, bh, bw, (x0 + x1) / 2, y - bh / 2, u));
  }
  // Reeds: 4 cm canes, a gap and a half between them, tight under the ceiling.
  const step = 0.11;
  for (let u = (alongZ ? z0 : x0) + 0.08; u < (alongZ ? z1 : x1) - 0.04; u += step) {
    if (alongZ) reed.push(box(w, 0.04, 0.045, (x0 + x1) / 2, y - 0.02, u));
    else reed.push(box(0.045, 0.04, d, u, y - 0.02, (z0 + z1) / 2));
  }
  return { timber, reed };
}

/**
 * The white roof slab over a room: a thin plate the size of the room plus
 * the eave, sitting on top of the ceiling slab. Neighbouring rooms at the
 * same height merge visually into one plate; a taller room's slab stops at
 * the shared wall and the lower roof butts against it.
 */
function roofSlab(r: Room): THREE.BufferGeometry {
  const [x0, z0, x1, z1] = r.bounds;
  const y = r.ceiling + 0.4;
  // Eaves only on sides that face the open (outdoors or the courtyard); where
  // another roofed room adjoins, the slab stops at the shared wall.
  const touches = (side: "w" | "e" | "s" | "n") =>
    rooms.some((o) => {
      if (o === r || !o.indoor) return false;
      const [ox0, oz0, ox1, oz1] = o.bounds;
      const overlapZ = Math.min(z1, oz1) - Math.max(z0, oz0) > 0.5;
      const overlapX = Math.min(x1, ox1) - Math.max(x0, ox0) > 0.5;
      if (side === "w") return ox1 === x0 && overlapZ;
      if (side === "e") return ox0 === x1 && overlapZ;
      if (side === "s") return oz1 === z0 && overlapX;
      return oz0 === z1 && overlapX;
    });
  const ew = touches("w") ? 0 : EAVE, ee = touches("e") ? 0 : EAVE, es = touches("s") ? 0 : EAVE, en = touches("n") ? 0 : EAVE;
  const w = x1 - x0 + ew + ee, d = z1 - z0 + es + en;
  return box(w, SLAB_T, d, x0 - ew + w / 2, y + SLAB_T / 2, z0 - es + d / 2);
}

export interface Architecture {
  group: THREE.Group;
  /** Meshes to raycast for floor taps. */
  floors: THREE.Mesh[];
}

export function buildArchitecture(mats: Record<MaterialKey, THREE.Material>): Architecture {
  const group = new THREE.Group();
  group.name = "architecture";
  const floors: THREE.Mesh[] = [];

  // Walls, bucketed by material.
  const byMat = new Map<MaterialKey, THREE.BufferGeometry[]>();
  const push = (key: MaterialKey, g: THREE.BufferGeometry) => {
    if (!byMat.has(key)) byMat.set(key, []);
    byMat.get(key)!.push(g);
  };
  for (const w of walls) {
    const key: MaterialKey = w.material ?? "plaster";
    for (const p of wallPieces(w)) push(key, p);
    // Stone walls are faced with plaster on the inside so the rooms stay white.
    if (key === "stone") {
      const axis: "x" | "z" = w.a[0] === w.b[0] ? "z" : "x";
      const inward = axis === "z" ? (w.a[0] < 0 ? 1 : -1) : (w.a[1] < 0 ? 1 : -1);
      const skin: Wall = {
        ...w,
        material: "plaster",
        thickness: 0.05,
        a: axis === "z" ? [w.a[0] + inward * (w.thickness / 2 - 0.02), w.a[1]] : [w.a[0], w.a[1] + inward * (w.thickness / 2 - 0.02)],
        b: axis === "z" ? [w.b[0] + inward * (w.thickness / 2 - 0.02), w.b[1]] : [w.b[0], w.b[1] + inward * (w.thickness / 2 - 0.02)],
      };
      for (const p of wallPieces(skin, axis === "z" ? w.a[0] : w.a[1], SKIN_CUT_GROW)) push("plaster", p);
    }
  }

  // Windows: a pane in the middle of the wall, a timber frame in the reveal,
  // a white sill through the wall, and blue shutters folded open on the outer
  // face, the side away from the room they light.
  for (const win of windows) {
    const r = roomById(win.room);
    const [rx0, rz0, rx1, rz1] = r.bounds;
    const fixed = win.axis === "x" ? win.at[1] : win.at[0];
    const centre = win.axis === "x" ? (rz0 + rz1) / 2 : (rx0 + rx1) / 2;
    const out = Math.sign(fixed - centre) || 1;
    const c = win.axis === "x" ? win.at[0] : win.at[1];
    const h = win.head - win.sill, cy = (win.sill + win.head) / 2;
    // `len` runs along the wall, `dep` across it.
    const place = (len: number, hh: number, dep: number, u: number, y: number, v: number) =>
      win.axis === "x" ? box(len, hh, dep, u, y, v) : box(dep, hh, len, v, y, u);
    push("glass", place(win.width, h, 0.02, c, cy, fixed));
    // The frame is let into the reveal by `bite`, so none of its faces sit on
    // the stone's cut faces; the sill's top likewise rides just above the
    // wall it crosses. Coincident faces flicker as the visitor moves.
    const fw = 0.08, fd = 0.12, bite = 0.01;
    push("timber", place(fw, h + bite, fd, c - win.width / 2 + fw / 2 - bite, cy + bite / 2, fixed));
    push("timber", place(fw, h + bite, fd, c + win.width / 2 - fw / 2 + bite, cy + bite / 2, fixed));
    push("timber", place(win.width, fw, fd, c, win.head - fw / 2 + bite, fixed));
    push("slab", place(win.width + 0.2, 0.06, WALL_T + 0.16, c, win.sill - 0.03 + 0.005, fixed));
    if (win.shutters !== false) {
      const lw = Math.min(0.7, win.width / 2), lt = 0.04;
      const v = fixed + out * (WALL_HALF + lt / 2 + 0.01);
      for (const side of [-1, 1]) push("aegean", place(lw, h - 0.04, lt, c + side * (win.width / 2 + lw / 2 + 0.03), cy, v));
    }
  }

  // Ceilings and the white roof slabs above them.
  for (const r of rooms) {
    if (!r.indoor) continue;
    push("ceiling", ceilingGeometry(r));
    push("slab", roofSlab(r));
    if (r.ceilingStyle === "beams") {
      const b = beamedCeiling(r);
      for (const g of b.timber) push("timber", g);
      for (const g of b.reed) push("reed", g);
    }
  }

  // The courtyard's stone table: a thick round top on a dry-stone drum, big
  // enough to eat at, ringed by low stone stools.
  {
    const { at, radius, height, seatR, seatHeight } = STONE_TABLE;
    const cyl = (r: number, h: number, x: number, y: number, z: number, seg = 40) => {
      const g = new THREE.CylinderGeometry(r, r, h, seg);
      g.translate(x, y, z);
      return worldPlanarUVs(g, STONE_TILE_M);
    };
    push("stone", cyl(radius, 0.14, at[0], height - 0.07, at[1]));
    push("stone", cyl(radius - 0.1, 0.05, at[0], height - 0.165, at[1]));
    push("stone", cyl(0.6, height - 0.19, at[0], (height - 0.19) / 2, at[1], 24));
    push("stone", cyl(0.8, 0.1, at[0], 0.05, at[1], 24));
    for (const seat of tableSeats()) {
      push("stone", cyl(seatR, seatHeight - 0.05, seat.at[0], (seatHeight - 0.05) / 2, seat.at[1], 16));
      push("stone", cyl(seatR + 0.03, 0.05, seat.at[0], seatHeight - 0.025, seat.at[1], 16));
    }
  }

  // Entrance porch: a deep white slab on two stone piers, east of the door.
  {
    const [dx, dz] = DOOR;
    const depth = 3.4, width = 8.0, h = 3.2;
    push("slab", box(depth + EAVE, SLAB_T, width, dx + depth / 2 + EAVE / 2, h + 0.4 + SLAB_T / 2, dz));
    for (const side of [-1, 1]) {
      push("stone", box(0.6, h + 0.4, 0.6, dx + depth - 0.3, (h + 0.4) / 2, dz + side * (width / 2 - 0.3)));
    }
    // A low stone bench either side of the door, under the porch, clear of the open doors.
    for (const side of [-1, 1]) push("stone", box(1.4, 0.45, 0.5, dx + 1.6, 0.225, dz + side * 3.3));

    // The portal: a stone surround standing 0.6 m proud of the façade, with
    // the same 3 m arch cut through it, so the entrance reads a metre deep.
    const pd = 0.6, half = 2.2, r = 1.5, spring = 1.5, top = h + 0.4;
    const px = dx + WALL_HALF + pd / 2;
    for (const side of [-1, 1]) push("stone", box(pd, spring, half - r, px, spring / 2, dz + side * (r + (half - r) / 2)));
    push("stone", archSpandrel("z", px, pd, dz - half, dz + half, dz, r, spring, top));

    // A pair of blue plank doors, hinged at the outer corners of the portal
    // and standing open at 60° to the wall, the way they'd be left on a warm
    // evening. The signature slot in layout.ts sits on the back of the north
    // leaf, between its battens.
    const leafW = 1.45, leafH = 2.85, leafT = 0.06;
    const leaf = (hingeZ: number, yaw: number) => {
      const parts: THREE.BufferGeometry[] = [];
      const planks = 5, gap = 0.015;
      const pw = (leafW - 0.04 - gap * (planks - 1)) / planks;
      for (let i = 0; i < planks; i++) parts.push(box(pw, leafH, leafT, 0.02 + pw / 2 + i * (pw + gap), leafH / 2, 0));
      // Two battens on the outer face and a top rail.
      for (const y of [0.55, leafH - 0.55]) parts.push(box(leafW - 0.1, 0.16, 0.04, leafW / 2, y, leafT / 2 + 0.02));
      const g = mergeGeometries(parts, false)!;
      for (const p of parts) p.dispose();
      g.applyMatrix4(_m.makeRotationY(yaw));
      g.applyMatrix4(_m.makeTranslation(dx + WALL_HALF + pd, 0.02, hingeZ));
      return g;
    };
    push("aegean", leaf(dz + r, -Math.PI / 6));
    push("aegean", leaf(dz - r, Math.PI / 6));
  }

  // The sea terrace: a whitewashed parapet along its west and north sides, a
  // taller wind wall along the south with a masonry bench against it, and the
  // pergola in front of the living room: timber posts and beams, rafters
  // across, and a layer of reed canes on top that stripes the light below.
  const terrace = roomById("deck");
  {
    const [x0, z0, x1, z1] = terrace.bounds;
    const t = 0.3, cap = 0.06;
    const runs: Array<[number, number, number, number, number]> = [
      [x0 - t / 2, z0 - t / 2, x0 + t / 2, z1 + t / 2, PARAPET_H],
      [x0 - t / 2, z1 - t / 2, x1, z1 + t / 2, PARAPET_H],
      // The south side is parapet like the rest, and stops at TERRACE_OPENING,
      // where the terrace meets the ledge down to the jetty.
      [x0 - t / 2, z0 - t / 2, TERRACE_OPENING[0], z0 + t / 2, PARAPET_H],
    ];
    for (const [a, b, c, d, h] of runs) {
      push("plaster", box(c - a, h, d - b, (a + c) / 2, h / 2, (b + d) / 2));
      push("slab", box(c - a + 0.1, cap, d - b + 0.1, (a + c) / 2, h + cap / 2, (b + d) / 2));
    }
  }
  {
    const [x0, z0, x1, z1] = PERGOLA;
    const h = PERGOLA_H;
    const postXs = [x0 + 0.4, (x0 + x1) / 2, x1 - 0.6];
    for (const x of postXs) for (const z of [z0 + 0.4, z1 - 0.4]) push("timber", box(0.2, h, 0.2, x, h / 2, z));
    // Two main beams along X, rafters across Z every 0.6 m.
    for (const z of [z0 + 0.4, z1 - 0.4]) push("timber", box(x1 - x0 + 0.4, 0.26, 0.22, (x0 + x1) / 2, h + 0.13, z));
    for (let x = x0 + 0.3; x <= x1 - 0.2 + 1e-6; x += 0.6) push("timber", box(0.1, 0.16, z1 - z0 + 0.6, x, h + 0.34, (z0 + z1) / 2));
    // Reeds along X, laid across the rafters with a cane's width between them.
    for (let z = z0 - 0.2; z <= z1 + 0.2 + 1e-6; z += 0.09) push("reed", box(x1 - x0 + 0.5, 0.04, 0.045, (x0 + x1) / 2, h + 0.44, z));
  }

  for (const [key, list] of byMat) {
    // Extruded arches are non-indexed; a merge needs every geometry alike.
    const alike = list.some((g) => !g.index) ? list.map((g) => (g.index ? g.toNonIndexed() : g)) : list;
    const merged = mergeGeometries(alike, false);
    if (!merged) continue;
    if (key === "stone") worldPlanarUVs(merged, STONE_TILE_M);
    const mesh = new THREE.Mesh(merged, mats[key]);
    mesh.name = `walls:${key}`;
    mesh.castShadow = key !== "glass";
    mesh.receiveShadow = key !== "glass";
    if (key === "glass") mesh.renderOrder = 10;
    group.add(mesh);
    for (const g of list) g.dispose();
  }

  // Floors: one merged vertex-coloured mesh for the roofed rooms.
  const floorGeos = rooms.filter((r) => r.indoor).map(floorGeometry);
  const floorMerged = mergeGeometries(floorGeos, false);
  if (floorMerged) {
    const mesh = new THREE.Mesh(floorMerged, mats.floor);
    mesh.name = "floors";
    mesh.receiveShadow = true;
    group.add(mesh);
    floors.push(mesh);
  }

  // The courtyard and the terrace: flagstones over white joints. The terrace
  // stands on a dry-stone plinth stepping down to the rocks.
  {
    const flags: THREE.BufferGeometry[] = [];
    const beds: THREE.BufferGeometry[] = [];
    const courtyard = roomById("courtyard");
    for (const [r, seed] of [[courtyard, 3], [terrace, 11]] as const) {
      const [x0, z0, x1, z1] = r.bounds;
      const p = paving(x0, z0, x1, z1, seed);
      flags.push(...p.flags);
      beds.push(p.bed);
    }
    const flagMesh = new THREE.Mesh(mergeGeometries(flags, false)!, mats.flag);
    for (const g of flags) g.dispose();
    flagMesh.name = "paving";
    flagMesh.castShadow = true;
    flagMesh.receiveShadow = true;
    group.add(flagMesh);
    floors.push(flagMesh);
    const bedMesh = new THREE.Mesh(mergeGeometries(beds, false)!, mats.mat);
    for (const g of beds) g.dispose();
    bedMesh.name = "joints";
    bedMesh.receiveShadow = true;
    group.add(bedMesh);
    floors.push(bedMesh);
    const [x0, z0, x1, z1] = terrace.bounds;
    const plinth = worldPlanarUVs(box(x1 - x0, 4.2, z1 - z0, (x0 + x1) / 2, -2.1, (z0 + z1) / 2), STONE_TILE_M);
    const plinthMesh = new THREE.Mesh(plinth, mats.stone);
    plinthMesh.castShadow = true;
    plinthMesh.receiveShadow = true;
    plinthMesh.name = "terrace-plinth";
    group.add(plinthMesh);
  }

  return { group, floors };
}
