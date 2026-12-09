import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { MaterialKey } from "./materials";
import { LIVING, LOUNGE, SCREENING, type Prop } from "../layout";
import { look } from "../look";

/**
 * Soft furnishings: a `sofa` (optionally with a corner back), a leather
 * `armchair`, a round oak `coffeetable`, a `sidetable` with a lamp,
 * and the `remote`. The screening room uses the sofa, table and remote.
 *
 * Local +Z is the front (the sitting side) of every piece; the layout's yaw
 * turns them. Sizes the collision footprints need live in `LOUNGE`.
 */

const _m = new THREE.Matrix4();
function box(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(_m.makeTranslation(x, y, z));
  return g;
}
/** A soft box: a cushion, an upholstered frame. */
function soft(w: number, h: number, d: number, x = 0, y = 0, z = 0, r = 0.04) {
  const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2) * 0.999);
  g.applyMatrix4(_m.makeTranslation(x, y, z));
  return g;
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
/** Give a geometry one flat vertex colour, so many colours share one material. */
function tint(g: THREE.BufferGeometry, hex: string) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position!.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}
/** Tilt a geometry back about local X through the point (y, z), so a back cushion leans. */
function lean(g: THREE.BufferGeometry, angle: number, y: number, z: number) {
  g.translate(0, -y, -z);
  g.rotateX(-angle);
  g.translate(0, y, z);
  return g;
}

const FABRIC = {
  sofa: "#7c7a55", // olive linen
  leather: "#8a4d2b", // cognac
  pillows: ["#b5562f", "#d9a441", "#efe7d8", "#3f5470", "#c9784d"],
  throw: "#e4d6bd",
};

/** The lounge's own finishes; the villa's oak comes from `mats`. */
function finishes() {
  const lift = look.interior.ambient * 0.35;
  const fabric = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  fabric.emissive.set("#ffffff").multiplyScalar(lift);
  const leather = new THREE.MeshStandardMaterial({ color: FABRIC.leather, roughness: 0.55 });
  leather.emissive.set(FABRIC.leather).multiplyScalar(look.interior.ambient * 0.6);
  return {
    fabric,
    leather,
    ceramic: new THREE.MeshStandardMaterial({ color: "#b8643e", roughness: 0.5 }),
    brass: new THREE.MeshStandardMaterial({ color: "#c9a24a", metalness: 0.8, roughness: 0.4 }),
    shade: new THREE.MeshStandardMaterial({ color: "#f3e6cc", emissive: look.interior.fixtureColor, emissiveIntensity: 0.9, roughness: 1, side: THREE.DoubleSide }),
  };
}
type Finishes = ReturnType<typeof finishes>;

/** Collect geometry per material, then make one mesh of each. */
class Kit {
  private lists = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(mat: THREE.Material, ...geos: THREE.BufferGeometry[]) {
    let l = this.lists.get(mat);
    if (!l) this.lists.set(mat, (l = []));
    l.push(...geos);
  }
  build(f: Finishes): THREE.Group {
    const grp = new THREE.Group();
    for (const [mat, geos] of this.lists) {
      // Rounded boxes come unindexed; merging needs every part the same.
      const flat = geos.map((x) => (x.index ? x.toNonIndexed() : x));
      const g = flat.length === 1 ? flat[0]! : mergeGeometries(flat, false)!;
      for (const x of geos) if (x !== g) x.dispose();
      for (const x of flat) if (x !== g) x.dispose();
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      grp.add(mesh);
    }
    grp.userData.dispose = () => { for (const m of Object.values(f)) m.dispose(); };
    return grp;
  }
}

/** A throw pillow leaning back against whatever is behind it. */
function pillow(k: Kit, f: Finishes, x: number, y: number, z: number, colour: string, turn = 0, s = 0.44) {
  const g = soft(s, s, 0.14, 0, 0, 0, 0.06);
  g.rotateX(-0.28);
  g.rotateY(turn);
  g.translate(x, y + s / 2, z);
  k.add(f.fabric, tint(g, colour));
}

/**
 * A run of sofa `length` long and `LOUNGE.sofaDepth` deep. `arm` puts an arm
 * on the left (−X), right (+X) or both ends; `corner` backs one end instead,
 * so two runs meet in an L. `pillows` is a list of indices into the palette.
 */
export function makeSofa(p: Prop, mats: Record<MaterialKey, THREE.Material>): THREE.Group {
  const f = finishes();
  const k = new Kit();
  const L = Number(p.params?.length ?? 2.2), D = LOUNGE.sofaDepth;
  const arm = String(p.params?.arm ?? "both"), corner = String(p.params?.corner ?? "none");
  const armL = arm === "left" || arm === "both", armR = arm === "right" || arm === "both";
  const AW = 0.2, BT = 0.2, base = 0.08, deck = 0.3, seatTop = 0.45, backTop = 0.76;
  const back = -D / 2;
  const cover = String(p.params?.fabric ?? FABRIC.sofa);
  const c = (g: THREE.BufferGeometry) => tint(g, cover);

  // Oak plinth, set back from the front so the sofa floats a little.
  k.add(mats.oak, box(L - 0.08, base, D - 0.1, 0, base / 2, -0.03));
  // Upholstered deck and back frame.
  k.add(f.fabric, c(soft(L, deck - base, D, 0, (base + deck) / 2, 0, 0.03)));
  k.add(f.fabric, c(soft(L, backTop - base, BT, 0, (base + backTop) / 2, back + BT / 2, 0.05)));
  if (corner === "left" || corner === "right") {
    const s = corner === "left" ? -1 : 1;
    k.add(f.fabric, c(soft(BT, backTop - base, D, s * (L / 2 - BT / 2), (base + backTop) / 2, 0, 0.05)));
  }
  if (armL) k.add(f.fabric, c(soft(AW, 0.62 - base, D, -L / 2 + AW / 2, (base + 0.62) / 2, 0, 0.07)));
  if (armR) k.add(f.fabric, c(soft(AW, 0.62 - base, D, L / 2 - AW / 2, (base + 0.62) / 2, 0, 0.07)));

  // The seat span between arms and corner backs, in cushions about 0.8 m wide.
  const x0 = -L / 2 + (armL ? AW : 0) + (corner === "left" ? BT : 0);
  const x1 = L / 2 - (armR ? AW : 0) - (corner === "right" ? BT : 0);
  const n = Math.max(1, Math.round((x1 - x0) / 0.8));
  const cw = (x1 - x0) / n, gap = 0.012;
  const sd = D - BT, sz = back + BT + sd / 2;
  for (let i = 0; i < n; i++) {
    const cx = x0 + cw * (i + 0.5);
    k.add(f.fabric, c(soft(cw - gap, seatTop - deck, sd - gap, cx, (deck + seatTop) / 2, sz + gap / 2, 0.05)));
    k.add(f.fabric, c(lean(soft(cw - gap, 0.44, 0.2, cx, seatTop + 0.21, back + BT + 0.1, 0.07), 0.16, seatTop, back + BT)));
  }
  // The corner seat gets a back cushion along its end too.
  if (corner === "left" || corner === "right") {
    const s = corner === "left" ? -1 : 1;
    const g = soft(0.2, 0.44, sd - 0.2, 0, 0, 0, 0.07);
    g.rotateZ(-s * 0.16);
    g.translate(s * (L / 2 - BT - 0.1), seatTop + 0.21, sz + 0.1);
    k.add(f.fabric, c(g));
  }

  // Throw pillows, spread along the seat.
  const list = String(p.params?.pillows ?? "").split(",").filter(Boolean).map(Number);
  list.forEach((pi, i) => {
    const t = list.length === 1 ? 0.5 : i / (list.length - 1);
    const px = x0 + 0.3 + t * (x1 - x0 - 0.6);
    pillow(k, f, px, seatTop, back + BT + 0.28, FABRIC.pillows[pi % FABRIC.pillows.length]!, (i % 2 ? 1 : -1) * 0.12);
  });
  // A folded throw over one arm.
  if (p.params?.throw && (armL || armR)) {
    const ax = armR ? L / 2 - AW / 2 : -L / 2 + AW / 2;
    k.add(f.fabric, tint(box(AW + 0.04, 0.03, 0.55, ax, 0.635, 0.05), FABRIC.throw));
    k.add(f.fabric, tint(box(0.02, 0.4, 0.55, ax + (armR ? 1 : -1) * (AW / 2 + 0.02), 0.44, 0.05), FABRIC.throw));
  }
  return k.build(f);
}

/** A low oak-framed armchair with cognac leather cushions. */
export function makeArmchair(p: Prop, mats: Record<MaterialKey, THREE.Material>): THREE.Group {
  const f = finishes();
  const k = new Kit();
  const W = LOUNGE.chair[0], D = LOUNGE.chair[1], armY = 0.58, seatY = 0.44;
  // Four posts that rise into the arms, and the arm boards on top.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) k.add(mats.oak, cyl(0.022, 0.018, armY, sx * (W / 2 - 0.04), armY / 2, sz * (D / 2 - 0.05), 10));
    k.add(mats.oak, box(0.075, 0.03, D, sx * (W / 2 - 0.04), armY + 0.015, 0));
    k.add(mats.oak, box(0.03, 0.05, D - 0.1, sx * (W / 2 - 0.04), 0.2, 0));
  }
  // The seat rails and a slung back frame.
  k.add(mats.oak, box(W - 0.08, 0.05, 0.03, 0, 0.22, D / 2 - 0.05), box(W - 0.08, 0.05, 0.03, 0, 0.22, -D / 2 + 0.05));
  const backPost = (sx: number) => lean(cyl(0.02, 0.02, 0.62, sx * (W / 2 - 0.1), 0.2 + 0.31, -D / 2 + 0.05, 8), 0.22, 0.2, -D / 2 + 0.05);
  k.add(mats.oak, backPost(-1), backPost(1), lean(box(W - 0.2, 0.04, 0.025, 0, 0.8, -D / 2 + 0.05), 0.22, 0.2, -D / 2 + 0.05));
  // Leather: a deep seat cushion and a leaning back cushion.
  k.add(f.leather, soft(W - 0.16, 0.2, D - 0.12, 0, seatY - 0.1 + 0.02, 0.02, 0.06));
  k.add(f.leather, lean(soft(W - 0.22, 0.46, 0.14, 0, seatY + 0.2, -D / 2 + 0.14, 0.06), 0.22, seatY - 0.05, -D / 2 + 0.1));
  const pi = p.params?.pillow;
  if (pi !== undefined) pillow(k, f, 0, seatY - 0.02, -D / 2 + 0.28, FABRIC.pillows[Number(pi) % FABRIC.pillows.length]!, 0, 0.36);
  return k.build(f);
}

/** A round oak coffee table with books, a candle, a mug and a bowl of lemons on it. */
export function makeCoffeeTable(mats: Record<MaterialKey, THREE.Material>): THREE.Group {
  const f = finishes();
  const k = new Kit();
  const R = LOUNGE.coffeeTable / 2, T = 0.4;
  k.add(mats.oak, cyl(R, R, 0.04, 0, T - 0.02, 0, 36), cyl(R * 0.75, R * 0.75, 0.025, 0, 0.12, 0, 30));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    k.add(mats.oak, cyl(0.025, 0.02, T - 0.04, Math.cos(a) * R * 0.72, (T - 0.04) / 2, Math.sin(a) * R * 0.72, 10));
  }
  // A stack of three books.
  const books: Array<[number, number, number, string]> = [[0.26, 0.2, 0.04, "#3f5470"], [0.24, 0.18, 0.035, "#b5562f"], [0.22, 0.16, 0.03, "#e8dfcf"]];
  let y = T;
  books.forEach(([w, d, h, col], i) => {
    const g = box(w, h, d, 0, 0, 0);
    g.rotateY(0.25 - i * 0.18);
    g.translate(-0.16, y + h / 2, 0.1);
    k.add(f.fabric, tint(g, col));
    y += h;
  });
  // A candle in a brass dish, a mug, and a bowl of lemons.
  k.add(f.brass, cyl(0.06, 0.05, 0.015, 0.18, T + 0.0075, -0.14, 18));
  k.add(f.fabric, tint(cyl(0.035, 0.035, 0.12, 0.18, T + 0.075, -0.14, 14), "#f4eee2"));
  k.add(f.ceramic, cyl(0.04, 0.036, 0.09, -0.12, y + 0.045, 0.08, 14));
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector2(0.13 * (0.35 + 0.65 * Math.sin((i / 8) * (Math.PI / 2))), (i / 8) * 0.07));
  pts.push(new THREE.Vector2(0.12, 0.07), new THREE.Vector2(0.117, 0.025));
  const bowl = new THREE.LatheGeometry(pts, 20);
  bowl.translate(0.14, T, 0.16);
  k.add(f.ceramic, bowl);
  for (const [lx, ly, lz] of [[0.1, 0.05, 0.14], [0.18, 0.05, 0.18], [0.14, 0.05, 0.22], [0.14, 0.09, 0.17]] as const) {
    k.add(f.fabric, tint(sphere(0.038, lx, T + ly, lz), "#e8c43a"));
  }
  return k.build(f);
}

/** A small round oak side table carrying a terracotta lamp with a lit linen shade. */
export function makeSideTable(mats: Record<MaterialKey, THREE.Material>): THREE.Group {
  const f = finishes();
  const k = new Kit();
  const R = LOUNGE.sideTable / 2, T = 0.55;
  k.add(mats.oak, cyl(R, R, 0.035, 0, T - 0.0175, 0, 28), cyl(0.03, 0.03, T - 0.05, 0, (T - 0.05) / 2 + 0.015, 0, 10), cyl(R * 0.7, R * 0.75, 0.03, 0, 0.015, 0, 24));
  // Lamp: a bellied terracotta base, a brass stem, and the shade.
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    pts.push(new THREE.Vector2(0.03 + 0.07 * Math.sin(t * Math.PI) + (1 - t) * 0.02, t * 0.24));
  }
  const base = new THREE.LatheGeometry(pts, 20);
  base.translate(0, T, 0);
  k.add(f.ceramic, base);
  k.add(f.brass, cyl(0.008, 0.008, 0.14, 0, T + 0.31, 0, 8));
  k.add(f.shade, new THREE.CylinderGeometry(0.11, 0.16, 0.2, 28, 1, true).translate(0, T + 0.44, 0));
  return k.build(f);
}

/**
 * The screening room's remote: a slim black handset lying on the coffee
 * table, its red play button proud of the rest. It is tiny, so an invisible
 * pad round it takes the tap (the raycaster ignores `visible`). Local +Z is
 * the end that points at the visitor; the layout's yaw turns it.
 */
export function makeRemote(): THREE.Group {
  const f = finishes();
  const k = new Kit();
  const { length: L, width: W } = SCREENING.remote;
  const H = 0.016;
  k.add(f.fabric, tint(soft(W, H, L, 0, H / 2, 0, 0.006), "#1b1b1d"));
  // Buttons: the play button, two rockers and a row of small keys, all
  // standing a touch proud of the body.
  const btn = (x: number, z: number, w: number, d: number, col: string, h = 0.004) => k.add(f.fabric, tint(soft(w, h, d, x, H + h / 2, z, 0.0015), col));
  btn(0, -L * 0.28, 0.016, 0.016, "#d9312a", 0.006);
  btn(-0.012, -L * 0.05, 0.008, 0.026, "#4a4a4e");
  btn(0.012, -L * 0.05, 0.008, 0.026, "#4a4a4e");
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) btn((c - 1) * 0.011, L * 0.14 + r * 0.011, 0.007, 0.007, "#3a3a3e", 0.003);
  const grp = k.build(f);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.42), new THREE.MeshBasicMaterial({ visible: false }));
  pad.position.y = 0.06;
  pad.visible = false;
  pad.name = "pick:remote";
  grp.add(pad);
  return grp;
}

/**
 * A console table for the living room's west piers: a dark timber top on two
 * lime-washed masonry ends, a low shelf with a basket and books, and a
 * gourd lamp at one end (`params.lamp`, −1 or +1 along local X; 0 for
 * none) whose linen shade glows and throws a small warm light. The photos standing on it are
 * frame slots (art.ts), not part of the prop.
 */
export function makeConsole(p: Prop, mats: Record<MaterialKey, THREE.Material>): THREE.Group {
  const f = finishes();
  const k = new Kit();
  const { length: L, depth: D, height: T } = LIVING.console;
  const end = 0.12;
  k.add(mats.timber, box(L, 0.05, D, 0, T - 0.025, 0));
  k.add(mats.plaster, soft(end, T - 0.05, D - 0.02, -L / 2 + end / 2 + 0.03, (T - 0.05) / 2, 0, 0.02), soft(end, T - 0.05, D - 0.02, L / 2 - end / 2 - 0.03, (T - 0.05) / 2, 0, 0.02));
  k.add(mats.timber, box(L - 2 * end - 0.06, 0.035, D - 0.06, 0, 0.2, 0));
  // On the shelf: a woven basket at one end, two books lying flat at the other.
  const lamp = Number(p.params?.lamp ?? 1);
  const side = lamp || 1;
  k.add(f.fabric, tint(cyl(0.17, 0.14, 0.2, side * 0.28, 0.3175, 0, 20), "#b89a6a"));
  k.add(f.fabric, tint(box(0.3, 0.04, 0.22, -side * 0.3, 0.2375, 0.02), "#3f5470"), tint(box(0.27, 0.035, 0.2, -side * 0.3, 0.275, 0.02), "#e8dfcf"));
  if (!lamp) return k.build(f);
  // The lamp: a bellied terracotta gourd, a brass neck, and the lit shade.
  const lx = side * (L / 2 - 0.18);
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    pts.push(new THREE.Vector2(0.03 + 0.1 * Math.sin(Math.min(1, t * 1.15) * Math.PI) + (1 - t) * 0.02, t * 0.3));
  }
  k.add(f.ceramic, new THREE.LatheGeometry(pts, 22).translate(lx, T, -0.04));
  k.add(f.brass, cyl(0.01, 0.01, 0.16, lx, T + 0.38, -0.04, 8));
  const shadeY = T + 0.52;
  k.add(f.shade, new THREE.CylinderGeometry(0.12, 0.17, 0.22, 28, 1, true).translate(lx, shadeY, -0.04));
  const grp = k.build(f);
  const light = new THREE.PointLight(look.interior.lampColor, look.interior.lampIntensity, 7, 2);
  light.position.set(lx, shadeY - 0.02, 0.02);
  light.castShadow = false;
  grp.add(light);
  return grp;
}

/** A pithos: a big terracotta storage jar with rope bands moulded round its shoulder. `params.height` in metres. */
export function makePithos(p: Prop): THREE.Group {
  const f = finishes();
  const k = new Kit();
  const H = Number(p.params?.height ?? 0.9), R = H * 0.34;
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    // Narrow foot, full shoulder high up, a short neck.
    const r = t < 0.85 ? R * (0.42 + 0.58 * Math.sin(Math.pow(t / 0.85, 0.8) * Math.PI * 0.92)) : R * 0.5;
    pts.push(new THREE.Vector2(r, t * H));
  }
  pts.push(new THREE.Vector2(R * 0.58, H), new THREE.Vector2(R * 0.58, H + 0.03), new THREE.Vector2(R * 0.46, H + 0.03), new THREE.Vector2(R * 0.44, H * 0.9));
  const clay = tint(new THREE.LatheGeometry(pts, 28), "#b0643f");
  k.add(f.fabric, clay);
  for (const [t, s] of [[0.62, 0.97], [0.7, 0.99]] as const) {
    const ring = new THREE.TorusGeometry(R * s, 0.012, 6, 36);
    ring.rotateX(Math.PI / 2);
    ring.translate(0, t * H, 0);
    k.add(f.fabric, tint(ring, "#9c5535"));
  }
  return k.build(f);
}

/**
 * Linen curtains for one of the arches onto the terrace: a timber rod over
 * the arch and a gathered panel drawn to each side. `params.width` is the
 * opening; local +Z faces into the room. The linen is self-lit a little, so
 * it glows with the sun behind it.
 */
export function makeCurtains(p: Prop, mats: Record<MaterialKey, THREE.Material>): THREE.Group {
  const W = Number(p.params?.width ?? 3), H = Number(p.params?.height ?? 3.15), PW = 0.5;
  const grp = new THREE.Group();
  const linen = new THREE.MeshStandardMaterial({ color: "#f1e9dc", roughness: 1, side: THREE.DoubleSide });
  linen.emissive.set("#ffdcb0").multiplyScalar(0.28);
  const geos: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(PW, H - 0.05, 14, 6);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      // Folds, gathered tighter at the top and flaring a little at the hem.
      const flare = 1 + 0.25 * (0.5 - y / (H - 0.05));
      pos.setX(i, x * flare);
      pos.setZ(i, Math.sin((x / PW) * Math.PI * 7) * 0.035 * flare);
    }
    g.computeVertexNormals();
    g.translate(s * (W / 2 - PW / 2 + 0.05), (H - 0.05) / 2, 0.1);
    geos.push(g);
  }
  const cloth = new THREE.Mesh(mergeGeometries(geos, false)!, linen);
  cloth.castShadow = false;
  cloth.receiveShadow = true;
  grp.add(cloth);
  const rod = new THREE.Mesh(cyl(0.02, 0.02, W + 0.5, 0, 0, 0, 10).rotateZ(Math.PI / 2).translate(0, H, 0.1), mats.timber);
  grp.add(rod);
  grp.userData.dispose = () => linen.dispose();
  return grp;
}
