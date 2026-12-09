import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { MaterialKey } from "./materials";
import { COFFEE, KITCHEN, WALLSHELVES } from "../layout";
import { STONE_TILE_M } from "./textures";
import { worldPlanarUVs } from "./uv";

/**
 * The kitchen along the workshop's back (east) wall. Two props:
 *
 * - `counter`: a plastered masonry run built against the east wall from
 *   corner to corner, with a basin let into its stone top under the window.
 *   The wall on the north side of the window carries two oak shelves of
 *   jars, bottles, bowls and cookbooks, a two-tier spice rack, a magnetic
 *   strip of knives, and a rail of hanging pans; the south side two more
 *   shelves of glasses, plates and cookbooks over a bread board.
 * - `island`: a long dry-stone island parallel to the counter, its white slab
 *   top carrying a five-burner hob with a stock pot and a skillet on it, a
 *   chopping board, a bowl of tomatoes, and four stools along its front.
 *
 * Local +Z is the room side of both (the counter's wall is at −Z); the
 * layout's yaw turns them. Sizes come from `KITCHEN` in layout.ts, which
 * the collision footprints read too.
 */

/** Worktop height. */
export const WORKTOP = 0.9;

const _m = new THREE.Matrix4();
function box(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(_m.makeTranslation(x, y, z));
  return g;
}
/** A box from its extents rather than its centre and size. */
function span(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  return box(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}
function cyl(rt: number, rb: number, h: number, x = 0, y = 0, z = 0, seg = 16) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.applyMatrix4(_m.makeTranslation(x, y, z));
  return g;
}
function sphere(r: number, x: number, y: number, z: number) {
  const g = new THREE.SphereGeometry(r, 12, 9);
  g.applyMatrix4(_m.makeTranslation(x, y, z));
  return g;
}
/** A flat ring lying in the XZ plane. */
function ring(r: number, tube: number, x: number, y: number, z: number) {
  const g = new THREE.TorusGeometry(r, tube, 8, 24);
  g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return g;
}
/** A disc standing in the XY plane (a pan hung flat against a wall, a knob on a face). */
function disc(r: number, h: number, x: number, y: number, z: number, seg = 24) {
  const g = new THREE.CylinderGeometry(r, r, h, seg);
  g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return g;
}
/** Give a geometry one flat vertex colour, so many colours share one material. */
function tint(g: THREE.BufferGeometry, hex: string) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position!.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}
function merged(geos: THREE.BufferGeometry[], mat: THREE.Material): THREE.Mesh | null {
  if (!geos.length) return null;
  // RoundedBoxGeometry is unindexed; a merge needs all or none indexed.
  if (geos.some((g) => !g.index)) geos = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const g = geos.length === 1 ? geos[0]! : mergeGeometries(geos, false)!;
  if (geos.length > 1) for (const x of geos) x.dispose();
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** The kitchen's own finishes; the villa's stone, slab, plaster and oak come from `mats`. */
function finishes() {
  return {
    steel: new THREE.MeshStandardMaterial({ color: "#b4b7bb", metalness: 0.85, roughness: 0.3 }),
    iron: new THREE.MeshStandardMaterial({ color: "#1e1d1c", roughness: 0.75, metalness: 0.3 }),
    copper: new THREE.MeshStandardMaterial({ color: "#b8642f", metalness: 0.8, roughness: 0.35 }),
    brass: new THREE.MeshStandardMaterial({ color: "#c9a24a", metalness: 0.8, roughness: 0.4 }),
    glass: new THREE.MeshStandardMaterial({ color: "#dfe9e2", roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false }),
    ceramic: new THREE.MeshStandardMaterial({ color: "#efe9df", roughness: 0.45 }),
    /** The espresso machine's white shell. */
    enamel: new THREE.MeshStandardMaterial({ color: "#f3f1ec", roughness: 0.3 }),
    walnut: new THREE.MeshStandardMaterial({ color: "#3d2b1f", roughness: 0.7 }),
    black: new THREE.MeshStandardMaterial({ color: "#151516", roughness: 0.35, metalness: 0.2 }),
    /** Everything with its own colour (spices, produce, bottles, books) in one vertex-coloured material. */
    colour: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
  };
}
type Finishes = ReturnType<typeof finishes>;

/** Collect geometry per material, then make one mesh of each. */
class Kit {
  private lists = new Map<THREE.Material, THREE.BufferGeometry[]>();
  /** Shift along local X applied to everything added, to dress one stretch of a long run in its own frame. */
  offset = 0;
  add(mat: THREE.Material, ...geos: THREE.BufferGeometry[]) {
    if (this.offset) for (const g of geos) g.translate(this.offset, 0, 0);
    let l = this.lists.get(mat);
    if (!l) this.lists.set(mat, (l = []));
    l.push(...geos);
  }
  into(grp: THREE.Group) {
    for (const [mat, geos] of this.lists) {
      const m = merged(geos, mat);
      if (m) grp.add(m);
    }
  }
}

const SPICES = ["#b8341f", "#d9a21b", "#6b7a3a", "#2b2622", "#8a5a2b", "#c2451c", "#e0c25a", "#4d6b3c", "#7d3b2a", "#a67c3d", "#5a3c26", "#c98b1e", "#3f5a2e", "#9c2f2f"];

/** A glass jar with a lid and something in it. */
function jar(k: Kit, f: Finishes, lid: THREE.Material, x: number, y: number, z: number, r: number, h: number, fill: string, fillTo = 0.78) {
  k.add(f.colour, tint(cyl(r * 0.9, r * 0.9, h * fillTo, x, y + (h * fillTo) / 2, z, 12), fill));
  k.add(f.glass, cyl(r, r, h, x, y + h / 2, z, 12));
  k.add(lid, cyl(r * 1.04, r * 1.04, h * 0.14, x, y + h + h * 0.07, z, 12));
}

/** A bottle: body, shoulder, neck and a cork. */
function bottle(k: Kit, f: Finishes, x: number, y: number, z: number, r: number, h: number, colour: string) {
  k.add(f.colour, tint(cyl(r, r, h, x, y + h / 2, z, 12), colour), tint(cyl(r * 0.36, r, h * 0.16, x, y + h + h * 0.08, z, 12), colour), tint(cyl(r * 0.36, r * 0.36, h * 0.32, x, y + h * 1.16 + h * 0.16, z, 10), colour));
  k.add(f.walnut, cyl(r * 0.3, r * 0.3, 0.02, x, y + h * 1.32 + 0.01, z, 8));
}

/** A knife lying flat (spine along +X) or hanging (blade up, handle down). */
function knife(k: Kit, f: Finishes, x: number, y: number, z: number, bladeL: number, bladeW: number, handleL: number, hanging: boolean) {
  if (hanging) {
    k.add(f.steel, box(bladeW, bladeL, 0.003, x, y - bladeL / 2, z));
    k.add(f.walnut, box(bladeW * 0.55 + 0.008, handleL, 0.018, x, y - bladeL - handleL / 2, z + 0.008));
  } else {
    k.add(f.steel, box(bladeL, 0.003, bladeW, x + bladeL / 2, y + 0.0015, z));
    k.add(f.walnut, box(handleL, 0.018, bladeW * 0.55 + 0.008, x - handleL / 2, y + 0.009, z));
  }
}

/** A bowl on a surface, with the given things heaped in it. */
function bowl(k: Kit, mat: THREE.Material, x: number, y: number, z: number, r: number, h: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(new THREE.Vector2(r * (0.35 + 0.65 * Math.sin((t * Math.PI) / 2)), t * h));
  }
  pts.push(new THREE.Vector2(r * 0.92, h), new THREE.Vector2(r * 0.9, h * 0.35));
  const g = new THREE.LatheGeometry(pts, 20);
  g.translate(x, y, z);
  k.add(mat, g);
}

export function makeCounter(mats: Record<MaterialKey, THREE.Material>): THREE.Group {
  const { counterLength: L, counterDepth: D, gap } = KITCHEN;
  const grp = new THREE.Group();
  const f = finishes();
  const k = new Kit();
  const wall = -D / 2; // the wall face, local Z
  const T = WORKTOP, slabT = 0.05;

  // The run: plastered masonry on a recessed concrete toe, under a stone
  // slab with the basin cut through it.
  k.add(mats.concrete, box(L - 0.1, 0.1, D - 0.1, 0, 0.05, -0.05));
  k.add(mats.plaster, box(L, T - slabT - 0.1, D - 0.02, 0, 0.1 + (T - slabT - 0.1) / 2, -0.01));
  const bx = 0, bz = -0.02, bw = 0.5, bd = 0.4; // the basin, under the window
  const stone = [
    span(-L / 2 - 0.02, bx - bw / 2, T - slabT, T, wall, D / 2 + 0.03),
    span(bx + bw / 2, L / 2 + 0.02, T - slabT, T, wall, D / 2 + 0.03),
    span(bx - bw / 2, bx + bw / 2, T - slabT, T, wall, bz - bd / 2),
    span(bx - bw / 2, bx + bw / 2, T - slabT, T, bz + bd / 2, D / 2 + 0.03),
  ].map((g) => worldPlanarUVs(g, STONE_TILE_M));
  k.add(mats.stone, ...stone);
  // The basin: a steel tub let into the hole, with a lipped rim, and a tap behind it.
  const depth = 0.18;
  k.add(f.steel,
    span(bx - bw / 2, bx + bw / 2, T - depth, T - depth + 0.01, bz - bd / 2, bz + bd / 2),
    span(bx - bw / 2, bx - bw / 2 + 0.01, T - depth, T, bz - bd / 2, bz + bd / 2),
    span(bx + bw / 2 - 0.01, bx + bw / 2, T - depth, T, bz - bd / 2, bz + bd / 2),
    span(bx - bw / 2, bx + bw / 2, T - depth, T, bz - bd / 2, bz - bd / 2 + 0.01),
    span(bx - bw / 2, bx + bw / 2, T - depth, T, bz + bd / 2 - 0.01, bz + bd / 2),
    span(bx - bw / 2 - 0.015, bx + bw / 2 + 0.015, T, T + 0.006, bz - bd / 2 - 0.015, bz + bd / 2 + 0.015),
    cyl(0.012, 0.014, 0.26, bx, T + 0.13, bz - bd / 2 - 0.07, 12),
  );
  const spout = new THREE.CylinderGeometry(0.01, 0.01, 0.2, 10);
  spout.rotateX(Math.PI / 2);
  spout.translate(bx, T + 0.26, bz - bd / 2 - 0.07 + 0.1);
  k.add(f.steel, spout, box(0.05, 0.01, 0.012, bx + 0.03, T + 0.2, bz - bd / 2 - 0.07));
  k.add(f.black, disc(0.05, 0.008, bx, T - depth + 0.012, bz, 16)); // the drain
  k.add(f.colour, tint(box(0.22, 0.006, 0.16, -0.5, T + 0.003, 0.12), "#e2ddd0")); // a cloth by the basin

  // The wall either side of the window: two stretches `S` long, each dressed
  // in its own frame (centre 0, −X toward the window on the north stretch).
  const S = (L - gap) / 2;
  const shelfD = 0.24, sT = 0.035, shelfZ = wall + shelfD / 2;
  const shelves = () => {
    for (const y of [1.42, 1.8]) {
      k.add(mats.oak, box(S - 0.2, sT, shelfD, 0, y - sT / 2, shelfZ));
      for (const x of [-S / 2 + 0.25, 0, S / 2 - 0.25]) k.add(mats.oak, box(0.03, 0.14, shelfD - 0.04, x, y - sT - 0.07, shelfZ - 0.01));
    }
  };

  // North of the window (local +X).
  k.offset = (gap + S) / 2;
  shelves();
  // Lower shelf: a row of jars, a stack of plates, two bowls and a terracotta pot.
  const s1 = 1.42, s2 = 1.8;
  const grains = ["#e6d3a3", "#c9a56a", "#8b5a2b", "#d9c98f", "#5c4a2e", "#c74a2a"];
  grains.forEach((c, i) => jar(k, f, mats.oak, -S / 2 + 0.2 + i * 0.125, s1, shelfZ, 0.05, 0.12 + (i % 2) * 0.03, c));
  for (let i = 0; i < 5; i++) k.add(f.ceramic, cyl(0.11, 0.1, 0.012, 0.15, s1 + 0.006 + i * 0.013, shelfZ, 20));
  bowl(k, f.ceramic, 0.45, s1, shelfZ, 0.1, 0.07);
  bowl(k, f.ceramic, 0.45, s1 + 0.07, shelfZ, 0.095, 0.07);
  k.add(f.colour, tint(cyl(0.08, 0.06, 0.13, 0.75, s1 + 0.065, shelfZ, 14), "#b5623a"), tint(cyl(0.085, 0.085, 0.02, 0.75, s1 + 0.14, shelfZ, 14), "#b5623a"));
  // Upper shelf: bottles, a mortar and pestle, a row of cookbooks, a copper pot.
  bottle(k, f, -S / 2 + 0.2, s2, shelfZ, 0.035, 0.22, "#6b7a2a");
  bottle(k, f, -S / 2 + 0.3, s2, shelfZ + 0.02, 0.03, 0.2, "#c9a92c");
  bottle(k, f, -S / 2 + 0.39, s2, shelfZ - 0.01, 0.033, 0.24, "#3f2a2a");
  bottle(k, f, -S / 2 + 0.48, s2, shelfZ + 0.02, 0.028, 0.18, "#7c1f2a");
  k.add(mats.stone, worldPlanarUVs(cyl(0.075, 0.055, 0.09, -0.15, s2 + 0.045, shelfZ, 14), STONE_TILE_M));
  const pestle = cyl(0.014, 0.02, 0.14, -0.1, s2 + 0.1, shelfZ + 0.02, 8);
  pestle.rotateZ(-0.6);
  pestle.translate(0.06, 0, 0);
  k.add(mats.stone, worldPlanarUVs(pestle, STONE_TILE_M));
  const spines = ["#b33a2f", "#2f4f6b", "#d8c9a5", "#5a6b3c", "#7a4a2a", "#e9e2d2", "#3b3a38"];
  spines.forEach((c, i) => {
    const h = 0.2 + (i % 3) * 0.025, w = 0.02 + (i % 2) * 0.012;
    k.add(f.colour, tint(box(w, h, 0.16, 0.12 + i * 0.036, s2 + h / 2, shelfZ), c));
  });
  k.add(f.copper, cyl(0.1, 0.09, 0.11, 0.7, s2 + 0.055, shelfZ, 18), cyl(0.104, 0.104, 0.012, 0.7, s2 + 0.116, shelfZ, 18), box(0.16, 0.012, 0.025, 0.85, s2 + 0.1, shelfZ));

  // The spice rack: two shallow oak ledges with a lip, each with a row of small jars.
  const rx = -0.72, rw = 0.56;
  [1.1, 1.24].forEach((y, row) => {
    k.add(mats.oak, box(rw, 0.02, 0.075, rx, y - 0.01, wall + 0.0375), box(rw, 0.035, 0.008, rx, y + 0.0175, wall + 0.071), box(0.02, 0.14, 0.075, rx - rw / 2 + 0.01, y + 0.06, wall + 0.0375), box(0.02, 0.14, 0.075, rx + rw / 2 - 0.01, y + 0.06, wall + 0.0375));
    for (let i = 0; i < 8; i++) jar(k, f, f.black, rx - rw / 2 + 0.05 + i * 0.066, y, wall + 0.04, 0.023, 0.065, SPICES[(row * 8 + i) % SPICES.length]!, 0.85);
  });

  // The magnetic strip and its knives, blades up against it and handles hanging.
  const kx = -0.12, ky = 1.3;
  k.add(f.steel, box(0.52, 0.03, 0.012, kx, ky, wall + 0.006));
  const knives: Array<[number, number, number]> = [[0.2, 0.045, 0.11], [0.16, 0.045, 0.1], [0.22, 0.03, 0.11], [0.09, 0.024, 0.085], [0.16, 0.08, 0.1]];
  knives.forEach(([bl, bw2, hl], i) => knife(k, f, kx - 0.2 + i * 0.1, ky + 0.012, wall + 0.014, bl, bw2, hl, true));

  // The pan rail: a steel bar on two brackets, hooks, and four pans hung flat against the wall.
  const railY = 2.5, railZ = wall + 0.075;
  const rail = new THREE.CylinderGeometry(0.011, 0.011, S - 0.4, 10);
  rail.rotateZ(Math.PI / 2);
  rail.translate(0, railY, railZ);
  k.add(f.steel, rail);
  for (const x of [-(S - 0.4) / 2 + 0.05, (S - 0.4) / 2 - 0.05]) k.add(f.steel, box(0.024, 0.024, 0.09, x, railY, wall + 0.045));
  const pans: Array<[number, THREE.Material, number, number]> = [[-0.45, f.iron, 0.13, 0.035], [-0.05, f.copper, 0.1, 0.06], [0.35, f.steel, 0.12, 0.04], [0.72, f.copper, 0.11, 0.1]];
  for (const [x, mat, r, h] of pans) {
    const handle = 0.2;
    k.add(f.steel, ring(0.014, 0.004, x, railY, railZ), box(0.006, 0.05, 0.006, x, railY - 0.03, railZ));
    k.add(mat, disc(r, h, x, railY - 0.06 - handle - r, wall + 0.05 + h / 2), box(0.028, handle + 0.02, 0.012, x, railY - 0.06 - handle / 2, wall + 0.05 + h / 2));
  }

  // On the worktop: a board leaning on the wall, a bowl of lemons, oil and a salt box, a cloth by the basin.
  const board = box(0.34, 0.5, 0.02, 0, 0.25, 0);
  board.rotateX(-0.22);
  board.translate(-0.78, T, wall + 0.06);
  k.add(mats.oak, board, box(0.09, 0.06, 0.07, 0.05, T + 0.03, wall + 0.12));
  bowl(k, f.ceramic, -0.3, T, 0.04, 0.14, 0.075);
  const lemon = (x: number, y: number, z: number) => {
    const g = new THREE.SphereGeometry(0.036, 12, 9);
    g.scale(1.15, 1, 1);
    g.translate(x, y, z);
    return tint(g, "#e8c530");
  };
  k.add(f.colour, lemon(-0.32, T + 0.08, 0.02), lemon(-0.26, T + 0.075, 0.08), lemon(-0.36, T + 0.075, 0.1), lemon(-0.24, T + 0.08, -0.02), lemon(-0.3, T + 0.135, 0.05));
  bottle(k, f, -0.02, T, -0.12, 0.035, 0.2, "#6b7a2a");
  k.add(f.walnut, ...[0, 1, 2, 3].map((i) => cyl(0.006, 0.006, 0.22, 0.4 + i * 0.03, T + 0.11, wall + 0.09 + (i % 2) * 0.02, 5))); // wooden spoons in a crock
  k.add(f.colour, tint(cyl(0.06, 0.05, 0.14, 0.44, T + 0.07, wall + 0.1, 14), "#8c7a66"));

  // South of the window (local −X): two more shelves, glasses and plates
  // below, cookbooks, jars and a jug above; a bread board and a bowl of
  // oranges on the worktop, a drying rack of plates by the basin.
  k.offset = -(gap + S) / 2;
  shelves();
  for (let i = 0; i < 6; i++) {
    const x = -S / 2 + 0.2 + i * 0.09;
    k.add(f.glass, cyl(0.035, 0.03, 0.11, x, s1 + 0.055, shelfZ, 12));
  }
  for (let i = 0; i < 6; i++) k.add(f.ceramic, cyl(0.12, 0.11, 0.012, 0.0, s1 + 0.006 + i * 0.013, shelfZ, 20));
  for (let i = 0; i < 3; i++) bowl(k, f.ceramic, 0.35, s1 + i * 0.05, shelfZ, 0.11 - i * 0.008, 0.06);
  k.add(f.colour, tint(cyl(0.08, 0.06, 0.13, S / 2 - 0.25, s1 + 0.065, shelfZ, 14), "#b5623a"));
  for (let i = 0; i < 6; i++) k.add(f.colour, tint(sphere(0.04, S / 2 - 0.25 + Math.cos(i * 2.1) * 0.05, s1 + 0.17 + (i % 3) * 0.03, shelfZ + Math.sin(i * 2.1) * 0.04), i % 2 ? "#3f6b2e" : "#5a8a3a"));
  const southSpines = ["#2f4f6b", "#d9a441", "#8b3a2f", "#e9e2d2", "#3f6b5a", "#7a6a8f"];
  southSpines.forEach((c, i) => {
    const h = 0.21 + (i % 3) * 0.02, w = 0.024 + (i % 2) * 0.01;
    k.add(f.colour, tint(box(w, h, 0.16, -S / 2 + 0.2 + i * 0.038, s2 + h / 2, shelfZ), c));
  });
  ["#e6d3a3", "#8b5a2b", "#d9c48a", "#c9502a"].forEach((c, i) => jar(k, f, mats.oak, 0.05 + i * 0.13, s2, shelfZ, 0.05, 0.14 + (i % 2) * 0.03, c));
  k.add(f.ceramic, cyl(0.07, 0.08, 0.2, S / 2 - 0.25, s2 + 0.1, shelfZ, 16), box(0.02, 0.1, 0.05, S / 2 - 0.17, s2 + 0.12, shelfZ));
  k.add(mats.oak, box(0.46, 0.03, 0.3, -0.45, T + 0.015, 0.02));
  const loaf = new THREE.SphereGeometry(1, 16, 10);
  loaf.scale(0.15, 0.07, 0.08);
  loaf.translate(-0.47, T + 0.05, 0.02);
  k.add(f.colour, tint(loaf, "#c98b4a"));
  bowl(k, f.ceramic, 0.1, T, 0.05, 0.14, 0.075);
  for (const [dx, dz, dy] of [[-0.04, 0, 0.08], [0.04, 0.03, 0.08], [0.01, -0.05, 0.08], [0, 0, 0.14]] as const) k.add(f.colour, tint(sphere(0.042, 0.1 + dx, T + dy, 0.05 + dz), "#e8872a"));
  for (let i = 0; i < 4; i++) k.add(f.ceramic, disc(0.11, 0.012, S / 2 - 0.35 + i * 0.05, T + 0.12, -0.05));
  k.add(f.steel, box(0.26, 0.01, 0.16, S / 2 - 0.28, T + 0.005, -0.05));
  k.offset = 0;

  k.into(grp);
  grp.userData.dispose = () => { for (const m of Object.values(f)) m.dispose(); };
  return grp;
}

export function makeIsland(mats: Record<MaterialKey, THREE.Material>): THREE.Group {
  const { islandLength: L, islandWidth: W } = KITCHEN;
  const grp = new THREE.Group();
  const f = finishes();
  const k = new Kit();
  const T = WORKTOP, slabT = 0.07;

  // The block: dry stone on a recessed toe, under a white slab that overhangs
  // for knees along the front.
  const bodyW = W - 0.3;
  // Finer courses than the walls, so the blocks read at island scale.
  k.add(mats.stone, worldPlanarUVs(box(L - 0.16, T - slabT - 0.08, bodyW, 0, 0.08 + (T - slabT - 0.08) / 2, 0), STONE_TILE_M * 0.55));
  k.add(mats.concrete, box(L - 0.3, 0.08, bodyW - 0.14, 0, 0.04, 0));
  k.add(mats.slab, box(L, slabT, W, 0, T - slabT / 2, 0));

  // The hob, on the end nearest the counter (local −X): a black glass panel
  // in a steel frame, five burners with cast-iron trivets, and knobs on the front.
  const hx = -L / 2 + 0.75;
  k.add(f.steel, box(1.0, 0.006, 0.6, hx, T + 0.003, 0));
  k.add(f.black, box(0.96, 0.008, 0.56, hx, T + 0.008, 0));
  const burners: Array<[number, number, number]> = [[-0.3, -0.16, 0.085], [0.3, -0.16, 0.085], [-0.3, 0.16, 0.085], [0.3, 0.16, 0.085], [0, 0, 0.115]];
  for (const [dx, dz, r] of burners) {
    const x = hx + dx, y = T + 0.012;
    k.add(f.brass, cyl(r * 0.4, r * 0.42, 0.014, x, y + 0.007, dz, 14));
    k.add(f.steel, cyl(r * 0.52, r * 0.52, 0.006, x, y + 0.003, dz, 16));
    k.add(f.iron, ring(r, 0.007, x, y + 0.02, dz));
    for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
      const bar = box(r * 2.05, 0.008, 0.012, 0, y + 0.02, 0);
      bar.rotateY(a);
      bar.translate(x, 0, dz);
      k.add(f.iron, bar);
    }
  }
  for (let i = 0; i < 5; i++) k.add(f.black, disc(0.017, 0.022, hx - 0.2 + i * 0.1, T - 0.035, W / 2 + 0.008, 14));
  // A stock pot simmering at the back and a skillet at the front.
  const px = hx - 0.3, pz = -0.16;
  k.add(f.steel, cyl(0.125, 0.12, 0.2, px, T + 0.13, pz, 22), cyl(0.13, 0.13, 0.012, px, T + 0.236, pz, 22), box(0.05, 0.012, 0.016, px - 0.15, T + 0.2, pz), box(0.05, 0.012, 0.016, px + 0.15, T + 0.2, pz));
  k.add(f.black, cyl(0.02, 0.025, 0.02, px, T + 0.25, pz, 10));
  const sx = hx + 0.3, sz = 0.16;
  const skilletHandle = box(0.2, 0.014, 0.03, 0, T + 0.055, 0);
  skilletHandle.rotateY(-0.55);
  skilletHandle.translate(sx + 0.2, 0, sz + 0.1);
  k.add(f.iron, cyl(0.135, 0.12, 0.04, sx, T + 0.05, sz, 22), skilletHandle);

  // The working end: a chopping board with a knife and a halved lemon, a
  // bowl of tomatoes, a wine bottle, a mortar and pestle, a folded cloth.
  const cx = L / 2 - 0.85;
  k.add(mats.oak, box(0.6, 0.03, 0.4, cx, T + 0.015, 0.05));
  knife(k, f, cx - 0.05, T + 0.03, 0.14, 0.2, 0.045, 0.11, false);
  k.add(f.colour, tint(cyl(0.038, 0.038, 0.03, cx - 0.14, T + 0.045, -0.06, 12), "#f2e08a"), tint(cyl(0.038, 0.038, 0.03, cx + 0.16, T + 0.045, -0.08, 12), "#f2e08a"));
  bowl(k, f.ceramic, cx - 0.55, T, -0.2, 0.13, 0.07);
  const tomato = (x: number, y: number, z: number) => tint(sphere(0.037, x, y, z), "#c8321f");
  k.add(f.colour, tomato(cx - 0.58, T + 0.08, -0.22), tomato(cx - 0.5, T + 0.08, -0.16), tomato(cx - 0.54, T + 0.075, -0.27), tomato(cx - 0.6, T + 0.125, -0.19));
  bottle(k, f, cx + 0.5, T, -0.3, 0.037, 0.23, "#2f3f2a");
  k.add(mats.stone, worldPlanarUVs(cyl(0.08, 0.06, 0.1, cx + 0.5, T + 0.05, 0.22, 14), STONE_TILE_M), worldPlanarUVs(cyl(0.016, 0.022, 0.15, cx + 0.5, T + 0.13, 0.22, 8), STONE_TILE_M));
  k.add(f.colour, tint(box(0.26, 0.02, 0.18, cx + 0.05, T + 0.01, -0.34), "#e2ddd0"));
  k.add(f.walnut, box(0.1, 0.05, 0.08, cx - 0.42, T + 0.025, 0.28));

  // Four stools along the front, tucked under the overhang, clear of the hob.
  for (const x of [-0.45, 0.35, 1.15, 1.95]) {
    const seatY = 0.68, z = W / 2 + 0.05;
    k.add(mats.oak, cyl(0.17, 0.16, 0.035, x, seatY - 0.0175, z, 20));
    for (const [lx, lz] of [[-0.11, -0.11], [0.11, -0.11], [-0.11, 0.11], [0.11, 0.11]] as const) {
      const leg = cyl(0.014, 0.018, seatY - 0.035, 0, (seatY - 0.035) / 2, 0, 8);
      leg.rotateX(-lz * 0.6);
      leg.rotateZ(lx * 0.6);
      leg.translate(x + lx, 0, z + lz);
      k.add(mats.oak, leg);
    }
    k.add(f.steel, ring(0.145, 0.006, x, 0.24, z));
  }

  k.into(grp);
  grp.userData.dispose = () => { for (const m of Object.values(f)) m.dispose(); };
  return grp;
}

/**
 * Open shelves on the wall over the island: three oak boards on brackets,
 * dressed with what a kitchen keeps in view (plates on edge, bowls, jars,
 * cookbooks, oils, a copper pot, herbs in pots), and a row of hooks under
 * the lowest with the ladles and boards on it. The wall is local z = 0;
 * everything stands in front of it (+Z). `WALLSHELVES.width` wide.
 */
export function makeWallShelves(mats: Record<MaterialKey, THREE.Material>): THREE.Group {
  const W = WALLSHELVES.width;
  const grp = new THREE.Group();
  const f = finishes();
  const k = new Kit();
  const shelfD = 0.26, sT = 0.04, z = shelfD / 2 + 0.005;
  const rows = [1.45, 1.95, 2.45];
  for (const y of rows) {
    k.add(mats.oak, box(W, sT, shelfD, 0, y - sT / 2, z));
    for (const x of [-W / 2 + 0.3, -W / 6, W / 6, W / 2 - 0.3]) k.add(mats.oak, box(0.035, 0.16, shelfD - 0.05, x, y - sT - 0.08, z - 0.02));
  }
  const [s1, s2, s3] = rows as [number, number, number];

  // Lowest shelf: plates on edge in a rack, a stack of bowls, jars of
  // grains and pulses, a pot of basil, a cutting board leaning at the end.
  for (let i = 0; i < 6; i++) k.add(f.ceramic, disc(0.12, 0.012, -W / 2 + 0.25 + i * 0.05, s1 + 0.12, z + 0.02));
  k.add(mats.oak, box(0.36, 0.02, 0.05, -W / 2 + 0.375, s1 + 0.01, z + 0.08), box(0.36, 0.02, 0.05, -W / 2 + 0.375, s1 + 0.01, z - 0.06));
  for (let i = 0; i < 4; i++) bowl(k, f.ceramic, -W / 2 + 0.85, s1 + i * 0.045, z, 0.12 - i * 0.008, 0.06);
  const grains = ["#e6d3a3", "#8b5a2b", "#d9c48a", "#5c6b3a", "#c9502a", "#f0e6c8"];
  grains.forEach((c, i) => jar(k, f, mats.oak, -0.35 + i * 0.16, s1, z, 0.06, 0.16 + (i % 3) * 0.03, c));
  k.add(f.colour, tint(cyl(0.085, 0.065, 0.14, W / 2 - 0.85, s1 + 0.07, z, 14), "#b5623a"));
  for (let i = 0; i < 7; i++) k.add(f.colour, tint(sphere(0.045, W / 2 - 0.85 + Math.cos(i * 1.9) * 0.06, s1 + 0.2 + (i % 3) * 0.03, z + Math.sin(i * 1.9) * 0.05), i % 2 ? "#3f6b2e" : "#5a8a3a"));
  const board = box(0.3, 0.42, 0.025, 0, 0.21, 0);
  board.rotateX(-0.18);
  board.translate(W / 2 - 0.35, s1, z + 0.06);
  k.add(mats.oak, board, cyl(0.02, 0.02, 0.03, W / 2 - 0.35, s1 + 0.36, z + 0.0, 8));

  // Middle shelf: cookbooks with a bookend, oils and vinegars, a stone
  // mortar, a copper pot, a stack of small plates and a coffee tin.
  const books = ["#a33b46", "#2f4f6f", "#d9a441", "#3f6b5a", "#e0c060", "#7a6a8f", "#8b3a2f", "#4a5d8a", "#c8763a"];
  books.forEach((c, i) => {
    const h = 0.22 + ((i * 7) % 4) * 0.02, w = 0.028 + (i % 3) * 0.006;
    k.add(f.colour, tint(box(w, h, 0.17, -W / 2 + 0.2 + i * 0.04, s2 + h / 2, z), c));
  });
  k.add(mats.stone, worldPlanarUVs(box(0.06, 0.14, 0.14, -W / 2 + 0.2 + books.length * 0.04 + 0.02, s2 + 0.07, z), STONE_TILE_M));
  bottle(k, f, -0.55, s2, z, 0.035, 0.24, "#6b7a2a");
  bottle(k, f, -0.45, s2, z + 0.03, 0.03, 0.21, "#c9a92c");
  bottle(k, f, -0.35, s2, z - 0.02, 0.033, 0.26, "#3f2a2a");
  bottle(k, f, -0.25, s2, z + 0.02, 0.03, 0.19, "#7c1f2a");
  k.add(mats.stone, worldPlanarUVs(cyl(0.085, 0.065, 0.1, 0.05, s2 + 0.05, z, 14), STONE_TILE_M), worldPlanarUVs(cyl(0.016, 0.022, 0.15, 0.1, s2 + 0.13, z + 0.02, 8), STONE_TILE_M));
  k.add(f.copper, cyl(0.11, 0.1, 0.13, 0.45, s2 + 0.065, z, 18), cyl(0.114, 0.114, 0.012, 0.45, s2 + 0.136, z, 18), box(0.18, 0.012, 0.025, 0.62, s2 + 0.12, z));
  for (let i = 0; i < 6; i++) k.add(f.ceramic, cyl(0.085, 0.08, 0.01, 0.9, s2 + 0.005 + i * 0.011, z, 18));
  k.add(f.colour, tint(cyl(0.06, 0.06, 0.14, W / 2 - 0.3, s2 + 0.07, z, 14), "#2b2622"), tint(cyl(0.062, 0.062, 0.015, W / 2 - 0.3, s2 + 0.145, z, 14), "#c9a24a"));

  // Top shelf: big serving platters on edge, a basket, demijohns of olive
  // oil, a row of preserving jars, and a trailing plant at the end.
  for (let i = 0; i < 3; i++) k.add(f.ceramic, disc(0.17, 0.014, -W / 2 + 0.3 + i * 0.09, s3 + 0.17, z + 0.02 - i * 0.01));
  k.add(f.colour, tint(cyl(0.16, 0.13, 0.14, -0.55, s3 + 0.07, z, 16), "#c9a06a"), tint(cyl(0.165, 0.165, 0.012, -0.55, s3 + 0.145, z, 16), "#a8814f"));
  for (const [x, c] of [[-0.1, "#7c8a2a"], [0.15, "#a3b23a"]] as const) k.add(f.colour, tint(cyl(0.09, 0.075, 0.2, x, s3 + 0.1, z, 14), c), tint(cyl(0.035, 0.09, 0.05, x, s3 + 0.225, z, 12), c), tint(cyl(0.035, 0.035, 0.08, x, s3 + 0.29, z, 10), c));
  for (let i = 0; i < 5; i++) jar(k, f, f.steel, 0.45 + i * 0.12, s3, z, 0.048, 0.13, ["#b8341f", "#e0c25a", "#c2451c", "#6b7a3a", "#d9a21b"][i]!);
  k.add(f.colour, tint(cyl(0.09, 0.07, 0.12, W / 2 - 0.25, s3 + 0.06, z, 14), "#b5623a"));
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    k.add(f.colour, tint(sphere(0.035 - t * 0.01, W / 2 - 0.25 + Math.sin(i * 2.1) * 0.08, s3 + 0.1 - t * 0.5, z + 0.06 + Math.cos(i * 1.3) * 0.05), i % 2 ? "#4f7a3a" : "#6a9a48"));
  }

  // Hooks under the lowest shelf: a ladle, a whisk, a spatula, tongs, a
  // striped tea towel and a string of garlic.
  const hookY = s1 - sT - 0.03, hookZ = z + 0.06;
  const hooks = [-W / 2 + 0.5, -W / 2 + 0.75, -W / 2 + 1.0, -W / 2 + 1.25, W / 2 - 0.9, W / 2 - 0.5];
  for (const x of hooks) k.add(f.steel, box(0.01, 0.01, 0.06, x, hookY, z + 0.03), box(0.01, 0.04, 0.01, x, hookY - 0.02, hookZ));
  k.add(f.steel, box(0.02, 0.26, 0.006, hooks[0]!, hookY - 0.15, hookZ), sphere(0.045, hooks[0]!, hookY - 0.3, hookZ + 0.01));
  k.add(f.steel, box(0.014, 0.24, 0.006, hooks[1]!, hookY - 0.14, hookZ), cyl(0.03, 0.045, 0.1, hooks[1]!, hookY - 0.31, hookZ, 8));
  k.add(f.steel, box(0.016, 0.22, 0.006, hooks[2]!, hookY - 0.13, hookZ), box(0.07, 0.11, 0.004, hooks[2]!, hookY - 0.3, hookZ));
  k.add(f.steel, box(0.014, 0.3, 0.006, hooks[3]! - 0.012, hookY - 0.17, hookZ), box(0.014, 0.3, 0.006, hooks[3]! + 0.012, hookY - 0.17, hookZ));
  k.add(f.colour, tint(box(0.16, 0.34, 0.012, hooks[4]!, hookY - 0.19, hookZ), "#e2ddd0"), tint(box(0.16, 0.03, 0.013, hooks[4]!, hookY - 0.12, hookZ), "#9a4f1f"), tint(box(0.16, 0.03, 0.013, hooks[4]!, hookY - 0.28, hookZ), "#9a4f1f"));
  for (let i = 0; i < 5; i++) k.add(f.colour, tint(sphere(0.035, hooks[5]! + (i % 2 ? 0.02 : -0.02), hookY - 0.06 - i * 0.055, hookZ), "#efe6d6"));

  k.into(grp);
  grp.userData.dispose = () => { for (const m of Object.values(f)) m.dispose(); };
  return grp;
}

/**
 * The coffee bar in the workshop's north-west corner: a short dry-stone run
 * with a white slab top against the spine wall, from the corner to the arch. On it
 * a white Meraki espresso machine (grinder built in, one group, a steam wand
 * into a milk jug), a knock box, a tamper on its mat, cups and a bag of
 * beans; over it two oak shelves of cups, mugs, jars of beans, a moka pot
 * and a pour-over. Local +Z is the room side (the wall is at −Z); local −X is
 * the corner end. `COFFEE` in layout.ts sizes it.
 */
export function makeCoffeeBar(mats: Record<MaterialKey, THREE.Material>): THREE.Group {
  const { length: L, depth: D } = COFFEE;
  const grp = new THREE.Group();
  const f = finishes();
  const k = new Kit();
  const wall = -D / 2;
  const T = WORKTOP, slabT = 0.05;

  // The run, as the island: dry stone in fine courses on a recessed
  // concrete toe, under a white slab.
  k.add(mats.concrete, box(L - 0.1, 0.1, D - 0.1, 0, 0.05, -0.05));
  k.add(mats.stone, worldPlanarUVs(box(L, T - slabT - 0.1, D - 0.02, 0, 0.1 + (T - slabT - 0.1) / 2, -0.01), STONE_TILE_M * 0.55));
  k.add(mats.slab, span(-L / 2 - 0.02, L / 2 + 0.02, T - slabT, T, wall, D / 2 + 0.03));

  const cup = (x: number, y: number, z: number, glaze = "#efe9df") => {
    k.add(f.ceramic, cyl(0.055, 0.05, 0.008, x, y + 0.004, z, 18));
    k.add(f.colour, tint(cyl(0.033, 0.025, 0.05, x, y + 0.008 + 0.025, z, 14), glaze), tint(box(0.012, 0.028, 0.008, x + 0.04, y + 0.038, z), glaze));
  };

  // The espresso machine, a white Meraki: a wide base that is also the drip
  // tray and scale, the grinder's column with its glass hopper of beans on
  // the left, the rounded body with its round screen on a neck on top, one
  // group with a single-spout portafilter on a walnut handle over a glass on
  // the scale, the water tank at the right, and the steam wand arching out of
  // the roof and down into a milk jug on the counter.
  const bx = -0.1, bw = 0.8, bd = 0.42, bz = wall + 0.04 + bd / 2, bh = 0.045;
  k.add(f.enamel, new RoundedBoxGeometry(bw, bh, bd, 2, 0.015).translate(bx, T + bh / 2, bz));
  for (let i = 0; i < 3; i++) k.add(f.steel, box(bw - 0.04, 0.003, 0.004, bx, T + 0.012 + i * 0.01, bz + bd / 2 + 0.001));
  const top0 = T + bh;
  // Grinder.
  const gx = -0.38, gz = -0.08;
  k.add(f.enamel, cyl(0.08, 0.08, 0.26, gx, top0 + 0.13, gz, 24));
  k.add(f.steel, cyl(0.082, 0.082, 0.012, gx, top0 + 0.266, gz, 24));
  k.add(f.colour, tint(cyl(0.07, 0.07, 0.13, gx, top0 + 0.272 + 0.065, gz, 20), "#3b2416"));
  k.add(f.glass, cyl(0.075, 0.075, 0.17, gx, top0 + 0.272 + 0.085, gz, 20));
  k.add(f.enamel, cyl(0.078, 0.078, 0.022, gx, top0 + 0.453, gz, 20), cyl(0.02, 0.02, 0.02, gx, top0 + 0.474, gz, 12));
  k.add(f.steel, box(0.05, 0.04, 0.06, gx, top0 + 0.16, gz + 0.1), cyl(0.012, 0.016, 0.03, gx, top0 + 0.125, gz + 0.12, 10));
  k.add(f.steel, cyl(0.035, 0.03, 0.06, gx, top0 + 0.03, gz + 0.12, 16)); // the dosing cup under the chute
  // Body.
  const mx = -0.08, mw = 0.34, mh = 0.38, md = 0.36, mz = wall + 0.05 + md / 2, front = mz + md / 2, roof = top0 + mh;
  k.add(f.enamel, new RoundedBoxGeometry(mw, mh, md, 3, 0.035).translate(mx, top0 + mh / 2, mz));
  k.add(f.enamel, cyl(0.028, 0.034, 0.05, mx, roof + 0.02, mz + 0.06, 16));
  const screen = cyl(0.056, 0.056, 0.016, 0, 0, 0, 28);
  screen.rotateX(0.55);
  screen.translate(mx, roof + 0.07, mz + 0.07);
  k.add(f.enamel, screen);
  const glassFace = cyl(0.046, 0.046, 0.004, 0, 0.009, 0, 28);
  glassFace.rotateX(0.55);
  glassFace.translate(mx, roof + 0.07, mz + 0.07);
  k.add(f.black, glassFace);
  // The group: one head, the portafilter locked in under it with a single spout.
  const gy = top0 + 0.22, hz = front + 0.05;
  k.add(f.enamel, box(0.1, 0.07, 0.06, mx, gy + 0.04, front + 0.02));
  k.add(f.steel, cyl(0.052, 0.056, 0.05, mx, gy, hz, 24));
  k.add(f.steel, cyl(0.046, 0.04, 0.04, mx, gy - 0.045, hz, 24), cyl(0.014, 0.006, 0.035, mx, gy - 0.082, hz, 10));
  const handle = new THREE.CylinderGeometry(0.015, 0.019, 0.16, 12);
  handle.rotateX(Math.PI / 2 - 0.12);
  handle.rotateY(-0.35);
  handle.translate(mx - 0.035, gy - 0.05, hz + 0.1);
  k.add(f.walnut, handle);
  k.add(f.black, box(0.15, 0.006, 0.13, mx, top0 + 0.003, front + 0.035)); // the scale's glass
  k.add(f.colour, tint(cyl(0.024, 0.022, 0.035, mx, top0 + 0.024, hz, 14), "#3b2416"));
  k.add(f.glass, cyl(0.03, 0.026, 0.07, mx, top0 + 0.041, hz, 16));
  // The water tank.
  k.add(f.glass, box(0.14, 0.34, 0.26, mx + mw / 2 + 0.08, top0 + 0.17, mz - 0.03));
  k.add(f.enamel, box(0.145, 0.02, 0.265, mx + mw / 2 + 0.08, top0 + 0.35, mz - 0.03));
  // The steam wand: a chrome gooseneck from the roof, its knob beside it, the tip in the jug.
  const sx = mx + mw / 2 - 0.05;
  const wand = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sx, roof - 0.01, front - 0.08),
    new THREE.Vector3(sx, roof + 0.06, front - 0.04),
    new THREE.Vector3(sx, roof + 0.06, front + 0.06),
    new THREE.Vector3(sx, roof - 0.04, front + 0.1),
    new THREE.Vector3(sx, T + 0.16, front + 0.11),
    new THREE.Vector3(sx, T + 0.08, front + 0.11),
  ]);
  k.add(f.steel, new THREE.TubeGeometry(wand, 40, 0.007, 8, false), cyl(0.014, 0.014, 0.02, sx, roof, front - 0.08, 12));
  k.add(f.steel, disc(0.022, 0.03, mx + mw / 2 - 0.05, top0 + 0.26, front + 0.012, 16));
  k.add(f.steel, cyl(0.042, 0.048, 0.11, sx, T + 0.055, front + 0.11, 18), box(0.012, 0.07, 0.03, sx + 0.055, T + 0.06, front + 0.11), box(0.02, 0.01, 0.03, sx - 0.05, T + 0.107, front + 0.11));

  // Knock box, tamper on its mat, two cups and a bag of beans.
  k.add(f.black, cyl(0.06, 0.055, 0.11, -0.66, T + 0.055, 0.12, 16));
  const bar = new THREE.CylinderGeometry(0.008, 0.008, 0.12, 8);
  bar.rotateZ(Math.PI / 2);
  bar.translate(-0.66, T + 0.1, 0.12);
  k.add(f.steel, bar);
  k.add(f.black, box(0.15, 0.01, 0.12, 0.42, T + 0.005, 0.17));
  k.add(f.steel, cyl(0.029, 0.029, 0.018, 0.42, T + 0.019, 0.17, 16));
  k.add(f.walnut, cyl(0.014, 0.02, 0.07, 0.42, T + 0.063, 0.17, 12), sphere(0.024, 0.42, T + 0.1, 0.17));
  cup(0.66, T, 0.15, "#b5623a");
  cup(0.6, T, 0.02);
  k.add(f.colour, tint(box(0.13, 0.2, 0.08, 0.64, T + 0.1, -0.19), "#b58a5a"), tint(box(0.13, 0.03, 0.03, 0.64, T + 0.215, -0.19), "#9c7448"), tint(box(0.08, 0.06, 0.002, 0.64, T + 0.1, -0.149), "#efe6d6"));

  // Two oak shelves on brackets.
  const shelfD = 0.24, sT = 0.035, shelfZ = wall + shelfD / 2;
  const [s1, s2] = [1.5, 1.9];
  for (const y of [s1, s2]) {
    k.add(mats.oak, box(L - 0.2, sT, shelfD, 0, y - sT / 2, shelfZ));
    for (const x of [-L / 2 + 0.25, L / 2 - 0.25]) k.add(mats.oak, box(0.03, 0.14, shelfD - 0.04, x, y - sT - 0.07, shelfZ - 0.01));
  }
  // Lower shelf: jars of beans, a row of mugs upside down, a moka pot, a pour-over on its carafe.
  const beans = ["#3b2416", "#5a3a22", "#2b1a10"];
  beans.forEach((c, i) => jar(k, f, mats.oak, -L / 2 + 0.2 + i * 0.13, s1, shelfZ, 0.055, 0.16, c, 0.7));
  const mugs = ["#efe9df", "#2f4f6b", "#efe9df", "#b5623a", "#efe9df"];
  mugs.forEach((c, i) => {
    const x = -0.2 + i * 0.1;
    k.add(f.colour, tint(cyl(0.036, 0.04, 0.09, x, s1 + 0.045, shelfZ, 14), c), tint(box(0.012, 0.05, 0.01, x + 0.045, s1 + 0.045, shelfZ), c));
  });
  const moka = (y0: number, x: number) => {
    k.add(f.steel, cyl(0.045, 0.055, 0.08, x, y0 + 0.04, shelfZ, 8), cyl(0.035, 0.035, 0.012, x, y0 + 0.086, shelfZ, 8), cyl(0.04, 0.052, 0.1, x, y0 + 0.142, shelfZ, 8), cyl(0.042, 0.03, 0.02, x, y0 + 0.2, shelfZ, 8));
    k.add(f.black, box(0.012, 0.09, 0.02, x + 0.065, y0 + 0.14, shelfZ), sphere(0.01, x, y0 + 0.215, shelfZ));
  };
  moka(s1, 0.42);
  k.add(f.glass, cyl(0.055, 0.06, 0.15, 0.62, s1 + 0.075, shelfZ, 16));
  k.add(f.colour, tint(cyl(0.052, 0.057, 0.05, 0.62, s1 + 0.025, shelfZ, 16), "#5a3a22"));
  k.add(f.walnut, cyl(0.058, 0.058, 0.02, 0.62, s1 + 0.14, shelfZ, 16));
  k.add(f.ceramic, cyl(0.07, 0.025, 0.08, 0.62, s1 + 0.19, shelfZ, 16));
  // Upper shelf: stacked espresso cups and saucers, tins, a stack of bowls, a small plant.
  for (let i = 0; i < 4; i++) k.add(f.ceramic, cyl(0.055, 0.05, 0.008, -0.55, s2 + 0.004 + i * 0.01, shelfZ, 18));
  for (let i = 0; i < 3; i++) k.add(f.ceramic, cyl(0.033, 0.025, 0.05, -0.38, s2 + 0.025 + i * 0.045, shelfZ, 14));
  for (const [x, c] of [[-0.15, "#2b2622"], [0.0, "#8b3a2f"], [0.15, "#c9a24a"]] as const) k.add(f.colour, tint(cyl(0.05, 0.05, 0.15, x, s2 + 0.075, shelfZ, 14), c), tint(cyl(0.052, 0.052, 0.015, x, s2 + 0.155, shelfZ, 14), "#1e1d1c"));
  for (let i = 0; i < 3; i++) bowl(k, f.ceramic, 0.38, s2 + i * 0.04, shelfZ, 0.09 - i * 0.006, 0.05);
  k.add(f.colour, tint(cyl(0.06, 0.045, 0.1, 0.6, s2 + 0.05, shelfZ, 14), "#b5623a"));
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    k.add(f.colour, tint(sphere(0.03 - t * 0.008, 0.6 + Math.sin(i * 2.3) * 0.06, s2 + 0.12 - t * 0.35, shelfZ + 0.05 + Math.cos(i * 1.7) * 0.04), i % 2 ? "#4f7a3a" : "#6a9a48"));
  }

  k.into(grp);
  grp.userData.dispose = () => { for (const m of Object.values(f)) m.dispose(); };
  return grp;
}
