import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GYM } from "../layout";

/**
 * The athletics room's gym wall: a `ballrack` of basketballs, a
 * `barbellrack` of Olympic bars standing upright against the wall, and
 * `platepegs`, a column of wall pegs hung with bumper plates.
 *
 * The origin is the centre of the footprint (as the collision layer reads
 * it); local −Z is the wall, local +Z the room. Sizes live in `GYM`.
 */

export interface GymMaterials {
  steel: THREE.Material;
  rubber: THREE.Material;
  /** Vertex-coloured, for the balls and the bumper plates. */
  paint: THREE.Material;
}

const _m = new THREE.Matrix4();
function box(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(_m.makeTranslation(x, y, z));
  return g;
}
/** A cylinder along local `axis`, centred at (x, y, z). */
function rod(r: number, len: number, axis: "x" | "y" | "z", x: number, y: number, z: number, seg = 12) {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  if (axis === "x") g.rotateZ(Math.PI / 2);
  if (axis === "z") g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return g;
}
function tint(g: THREE.BufferGeometry, hex: string) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position!.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}
function mesh(geos: THREE.BufferGeometry[], mat: THREE.Material) {
  const merged = mergeGeometries(geos, false)!;
  for (const g of geos) g.dispose();
  return new THREE.Mesh(merged, mat);
}

const BALL = { r: 0.12, orange: "#c8602a", seam: "#1b1612" };

/** Two tiers of basketballs cradled between steel rails, the upper tier set back. */
export function makeBallRack(m: GymMaterials): THREE.Object3D {
  const { length: L, depth: D } = GYM.ballRack;
  const frame: THREE.BufferGeometry[] = [];
  const balls: THREE.BufferGeometry[] = [];
  const back = -D / 2;
  const tiers = [
    { y: 0.28, z: 0.06 }, // front, low
    { y: 0.7, z: -0.09 }, // back, high
  ];
  // Side frames: a tall upright at the wall, a short one under the front
  // rail, a foot joining them, and an arm out to each tier's rails.
  for (const side of [-1, 1]) {
    const x = side * (L / 2 - 0.02);
    const front = tiers[0]!.z + 0.075;
    frame.push(box(0.04, 0.95, 0.04, x, 0.475, back + 0.04));
    frame.push(box(0.04, tiers[0]!.y, 0.04, x, tiers[0]!.y / 2, front));
    frame.push(box(0.04, 0.04, front - back, x, 0.02, (front + back) / 2));
    for (const t of tiers) {
      const z1 = t.z + 0.075;
      frame.push(box(0.03, 0.03, z1 - back - 0.04, x, t.y, (z1 + back + 0.04) / 2));
    }
  }
  const n = Math.floor((L - 0.1) / (BALL.r * 2 + 0.02));
  const pitch = (L - 0.1) / n;
  for (const t of tiers) {
    // Two rails per tier; the balls sit in the gap between them.
    for (const dz of [-0.075, 0.075]) frame.push(rod(0.014, L, "x", 0, t.y, t.z + dz, 8));
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + 0.05 + pitch * (i + 0.5);
      // Resting on the two rails: the centre sits where the ball touches both.
      const y = t.y + Math.sqrt((BALL.r + 0.014) ** 2 - 0.075 ** 2);
      const s = new THREE.SphereGeometry(BALL.r, 20, 14);
      // A little turn each so the seams don't line up.
      s.rotateY(i * 0.7).rotateX(i * 0.4);
      s.translate(x, y, t.z);
      balls.push(tint(s, BALL.orange));
      for (const [ax, ay] of [[0, 0], [Math.PI / 2, i * 0.7]] as const) {
        const seam = new THREE.TorusGeometry(BALL.r * 1.003, 0.0035, 4, 32);
        seam.rotateX(ax).rotateY(ay);
        seam.translate(x, y, t.z);
        balls.push(tint(seam, BALL.seam));
      }
    }
  }
  const grp = new THREE.Group();
  grp.add(mesh(frame, m.steel), mesh(balls, m.paint));
  return grp;
}

/** Olympic bars stood on end: a rubber-topped floor base with a sleeve per bar, and a wall bracket with a hook per bar near the top. */
export function makeBarbellRack(m: GymMaterials, bars = GYM.barbellRack.bars): THREE.Object3D {
  const { width: W, depth: D } = GYM.barbellRack;
  const back = -D / 2;
  const zBar = back + 0.12;
  const steel: THREE.BufferGeometry[] = [];
  const rubber: THREE.BufferGeometry[] = [];
  rubber.push(box(W, 0.05, D, 0, 0.025, 0));
  steel.push(box(W, 0.06, 0.03, 0, 1.95, back + 0.015)); // bracket plate
  const pitch = (W - 0.16) / Math.max(1, bars - 1);
  for (let i = 0; i < bars; i++) {
    const x = -W / 2 + 0.08 + pitch * i;
    steel.push(rod(0.034, 0.08, "y", x, 0.09, zBar)); // floor cup
    steel.push(rod(0.012, 0.12, "z", x, 1.95, back + 0.06, 6)); // hook arm
    // The bar: sleeves at both ends, knurled shaft between. 2.2 m, standing on its end cap.
    steel.push(rod(0.025, 0.42, "y", x, 0.06 + 0.21, zBar, 14));
    steel.push(rod(0.036, 0.03, "y", x, 0.06 + 0.435, zBar, 14)); // collar
    steel.push(rod(0.014, 1.31, "y", x, 0.06 + 1.1, zBar, 10));
    steel.push(rod(0.036, 0.03, "y", x, 0.06 + 1.765, zBar, 14));
    steel.push(rod(0.025, 0.42, "y", x, 0.06 + 1.99, zBar, 14));
  }
  const grp = new THREE.Group();
  grp.add(mesh(steel, m.steel), mesh(rubber, m.rubber));
  return grp;
}

/** Competition bumper colours by radius: 25 red, 20 blue, 15 yellow, 10 green, 5 black. */
const BUMPERS: Array<[number, string, number]> = [
  [0.225, "#b3261e", 0.065],
  [0.225, "#1f4f99", 0.055],
  [0.225, "#d9a520", 0.045],
  [0.225, "#2f7a3b", 0.035],
  [0.16, "#26262a", 0.03],
];

/**
 * A column of wall pegs, each hung with bumper plates standing flat against
 * the wall. `params.stack` is a string of bumper indices per peg, top down,
 * e.g. "01|22|344".
 */
export function makePlatePegs(m: GymMaterials, stack: string): THREE.Object3D {
  const { depth: D } = GYM.platePegs;
  const back = -D / 2;
  const pegs = stack.split("|");
  const steel: THREE.BufferGeometry[] = [];
  const plates: THREE.BufferGeometry[] = [];
  const top = 0.35 + 0.6 * (pegs.length - 1);
  steel.push(box(0.08, top + 0.3, 0.02, 0, (top + 0.3) / 2 + 0.05, back + 0.01)); // wall strap
  pegs.forEach((s, i) => {
    const y = top - i * 0.6;
    steel.push(rod(0.025, D - 0.02, "z", 0, y, back + (D - 0.02) / 2 + 0.02, 12));
    let z = back + 0.03;
    for (const ch of s) {
      const [r, color, t] = BUMPERS[Number(ch)] ?? BUMPERS[4]!;
      const g = new THREE.CylinderGeometry(r, r, t, 32);
      g.rotateX(Math.PI / 2);
      // Plates hang from the peg through their hub, so they sit low on it.
      g.translate(0, y - 0.02, z + t / 2);
      plates.push(tint(g, color));
      const hub = new THREE.CylinderGeometry(0.05, 0.05, t + 0.004, 16);
      hub.rotateX(Math.PI / 2);
      hub.translate(0, y - 0.02, z + t / 2);
      plates.push(tint(hub, "#b9bbbe"));
      z += t + 0.004;
    }
  });
  const grp = new THREE.Group();
  grp.add(mesh(steel, m.steel), mesh(plates, m.paint));
  return grp;
}

/** Topsheet colours for each pair on the wall, bottom pair first: [ski, stripe]. */
const SKI_PAIRS: Array<[string, string]> = [
  ["#1c1d20", "#c8402c"],
  ["#e9e6e0", "#2d5c98"],
];

/**
 * Two pairs of skis hung upright on the wall, side by side, tails clear of
 * the floor and tips curling out into the room, each pair held by a steel
 * bracket across its waist; a pair of ski boots stands on the floor below.
 */
export function makeSkis(m: GymMaterials): THREE.Object3D {
  const { depth: D, length: L } = GYM.skis;
  const parts: THREE.BufferGeometry[] = [];
  const back = -D / 2;
  const t = 0.018, w = 0.085, tipLen = 0.2, tail = 0.45;
  const steel = "#8f9296";
  SKI_PAIRS.forEach(([body, stripe], p) => {
    const cx = p === 0 ? -0.26 : 0.26;
    for (const side of [-1, 1]) {
      const x = cx + side * (w / 2 + 0.006);
      const z = back + 0.012 + t / 2;
      // Built from the tail up, topsheet facing the room.
      const ski: THREE.BufferGeometry[] = [];
      ski.push(tint(box(w, L - tipLen, t, 0, (L - tipLen) / 2, 0), body));
      ski.push(tint(box(w - 0.03, L - tipLen - 0.12, 0.003, 0, (L - tipLen) / 2 - 0.04, t / 2 + 0.0015), stripe));
      const tip = tint(box(w, tipLen, t, 0, tipLen / 2, 0), body);
      tip.rotateX(0.35);
      tip.translate(0, L - tipLen, 0);
      ski.push(tip);
      // Bindings: heel and toe pieces just below the middle.
      ski.push(tint(box(0.065, 0.13, 0.055, 0, 0.5, t / 2 + 0.027), "#2a2b2e"));
      ski.push(tint(box(0.065, 0.09, 0.045, 0, 0.83, t / 2 + 0.022), "#b9bbbe"));
      for (const g of ski) {
        g.translate(x, tail, z);
        parts.push(g);
      }
    }
    // The bracket: a bar across the pair above the bindings, on two arms from the wall.
    const y = tail + 1.02, zf = back + 0.012 + t + 0.02;
    parts.push(tint(rod(0.01, 2 * w + 0.07, "x", cx, y, zf, 8), steel));
    for (const side of [-1, 1]) parts.push(tint(rod(0.01, zf - back, "z", cx + side * (w + 0.03), y, (zf + back) / 2, 8), steel));
  });
  // The boots, side by side on the floor, toes into the room.
  for (const x of [-0.11, 0.11]) {
    const z = back + 0.22;
    parts.push(tint(box(0.11, 0.03, 0.31, x, 0.015, z), "#1b1b1d"));
    parts.push(tint(box(0.1, 0.13, 0.27, x, 0.095, z + 0.01), "#2b2d31"));
    parts.push(tint(box(0.11, 0.22, 0.14, x, 0.26, z - 0.06), "#2b2d31"));
    parts.push(tint(box(0.07, 0.16, 0.03, x, 0.22, z + 0.02), "#3a6fb0")); // tongue
    for (const [y, dz] of [[0.12, 0.06], [0.22, -0.02], [0.32, -0.04]] as const) {
      parts.push(tint(box(0.114, 0.015, 0.04, x, y, z + dz), "#c9cbce")); // buckles
    }
  }
  const merged = mergeGeometries(parts, false)!;
  for (const g of parts) g.dispose();
  return new THREE.Mesh(merged, m.paint);
}
