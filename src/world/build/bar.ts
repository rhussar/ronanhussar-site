import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { MaterialKey } from "./materials";
import { BAR, barBack, barDir } from "../layout";

/**
 * The bar along the workshop's north wall: a counter on a gentle arc
 * (`BAR`) bowing out into the room, oak-fronted with a pale stone top and an
 * overhang on the guests' side; behind it a straight back counter against
 * the wall with three oak shelves of bottles over it; `barstool`s round the
 * outside.
 *
 * `curvedbar` is built in room axes about the arc's centre (yaw 0), out
 * beyond the wall, so the arc's angle θ is centred on 270° (due south); see
 * `barDir`. The prop itself stands at the wall face under that centre. The
 * collision layer reads the same numbers.
 */

export interface BarMaterials {
  steel: THREE.Material;
  /** Vertex-coloured: bottles, leather, glass. */
  paint: THREE.Material;
}

const _m = new THREE.Matrix4();
function box(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(_m.makeTranslation(x, y, z));
  return g;
}
function cyl(rt: number, rb: number, h: number, x = 0, y = 0, z = 0, seg = 16) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.applyMatrix4(_m.makeTranslation(x, y, z));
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
function merged(geos: THREE.BufferGeometry[], mat: THREE.Material) {
  // Extrusions carry a `uv` and groups the boxes don't; keep the common attributes.
  geos = geos.map((g) => {
    if (!g.index) return g;
    const flat = g.toNonIndexed();
    g.dispose();
    return flat;
  });
  for (const g of geos) {
    g.clearGroups();
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv" && k !== "color") g.deleteAttribute(k);
  }
  const m = mergeGeometries(geos, false)!;
  for (const g of geos) g.dispose();
  const mesh = new THREE.Mesh(m, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const rad = THREE.MathUtils.degToRad;

/** A slab of the ring between radii ri and ro, from y0 up h, over the bar's arc (optionally trimmed at each end). */
function sector(ri: number, ro: number, y0: number, h: number, trim = 0) {
  const a0 = rad(BAR.from) + trim / ro, a1 = rad(BAR.to) - trim / ro;
  // Shape space: a room point at angle θ, radius r is (−r cos θ, −r sin θ), i.e. polar angle θ + π.
  const s = new THREE.Shape();
  s.moveTo(-ro * Math.cos(a0), -ro * Math.sin(a0));
  s.absarc(0, 0, ro, a0 + Math.PI, a1 + Math.PI, false);
  s.lineTo(-ri * Math.cos(a1), -ri * Math.sin(a1));
  s.absarc(0, 0, ri, a1 + Math.PI, a0 + Math.PI, true);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 48 });
  g.rotateX(-Math.PI / 2); // extrusion → +Y, shape y → room z
  g.translate(0, y0, 0);
  return g;
}

const BOTTLES = ["#2f4a2b", "#6b3a1f", "#c9b27a", "#1f3a52", "#8c2a22", "#d9d4c7", "#3d2a18", "#5a6b3a"];

export function makeCurvedBar(mats: Record<MaterialKey, THREE.Material>, m: BarMaterials): THREE.Group {
  const grp = new THREE.Group();
  const { inner, outer, top, overhang } = BAR;
  const oak: THREE.BufferGeometry[] = [];
  const slab: THREE.BufferGeometry[] = [];
  const paint: THREE.BufferGeometry[] = [];

  // The counter: a dark plinth, the oak body, a pale stone top overhanging the guests' side.
  paint.push(tint(sector(inner + 0.04, outer - 0.04, 0, 0.1), "#2a2622"));
  oak.push(sector(inner, outer, 0.1, top - 0.1 - 0.05));
  slab.push(sector(inner - 0.03, outer + overhang, top - 0.05, 0.05));
  // A bowl of lemons on the counter.
  const mid = (inner + outer) / 2;
  {
    const [x, z] = barDir(rad(262)).map((v) => v * mid) as [number, number];
    paint.push(tint(cyl(0.12, 0.07, 0.07, x, top + 0.035, z, 18), "#e9e4da"));
    for (const [dx, dz] of [[-0.04, 0], [0.04, 0.02], [0, -0.04]]) paint.push(tint(new THREE.SphereGeometry(0.035, 10, 8).translate(x + dx!, top + 0.08, z + dz!), "#e3c33a"));
  }

  // The back counter: a straight run against the wall, a walkway's width
  // behind the arc. Local coordinates are room coordinates less the centre.
  const { depth: bd, height: bh, length: bl } = BAR.back;
  const [cx, cz] = BAR.center;
  const [bx0, , bx1, wz] = barBack();
  const wall = wz - cz; // the wall face, local z; the room is toward −z
  const bmx = (bx0 + bx1) / 2 - cx;
  oak.push(box(bl, bh - 0.04, bd, bmx, (bh - 0.04) / 2, wall - bd / 2));
  slab.push(box(bl + 0.02, 0.04, bd + 0.02, bmx, bh - 0.02, wall - bd / 2 - 0.01));
  // The drinks rack on the wall over it: oak shelves on brackets, a row of
  // bottles on each and along the back of the counter under them.
  let k = 0;
  const bottle = (x: number, y: number, z: number, tall: boolean) => {
    const hex = BOTTLES[k++ % BOTTLES.length]!;
    const h = tall ? 0.28 : 0.2;
    paint.push(tint(cyl(0.035, 0.035, h, x, y + h / 2, z, 10), hex));
    paint.push(tint(cyl(0.012, 0.03, 0.08, x, y + h + 0.04, z, 8), hex));
  };
  const { length: rl, depth: rd, shelves, pitch } = BAR.rack;
  const rz = wall - rd / 2, n = Math.floor((rl - 0.2) / 0.11);
  for (let i = 0; i <= shelves; i++) {
    const y = bh + i * pitch;
    if (i > 0) {
      oak.push(box(rl, 0.03, rd, bmx, y - 0.015, rz));
      for (const x of [-rl / 2 + 0.2, 0, rl / 2 - 0.2]) oak.push(box(0.03, 0.12, rd - 0.04, bmx + x, y - 0.09, rz + 0.01));
    }
    if (i === shelves) continue;
    for (let j = 0; j < n; j++) bottle(bmx - ((n - 1) * 0.11) / 2 + j * 0.11, y, rz, (j + i) % 3 !== 1);
  }

  grp.add(merged(oak, mats.oak), merged(slab, mats.slab), merged(paint, m.paint));
  // The prop stands at the wall face under the centre; the arc's centre is out beyond it.
  for (const c of grp.children) c.position.z = cz - wz;
  return grp;
}

/** A bar stool: a round cognac leather seat on a steel post with a foot ring and a heavy base. */
export function makeBarStool(m: BarMaterials): THREE.Group {
  const seatY = BAR.stools.seat;
  const steel: THREE.BufferGeometry[] = [
    cyl(0.2, 0.22, 0.03, 0, 0.015, 0, 24),
    cyl(0.025, 0.025, seatY - 0.08, 0, (seatY - 0.08) / 2, 0, 12),
    new THREE.TorusGeometry(0.17, 0.012, 6, 28).rotateX(Math.PI / 2).translate(0, 0.3, 0),
  ];
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) steel.push(box(0.012, 0.012, 0.17).translate(0, 0, 0.085).rotateY(a).translate(0, 0.3, 0));
  const leather = [tint(cyl(0.2, 0.18, 0.07, 0, seatY - 0.035, 0, 28), "#8a4d2b")];
  const grp = new THREE.Group();
  grp.add(merged(steel, m.steel), merged(leather, m.paint));
  return grp;
}
