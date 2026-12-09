import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BOOKSHELF_D, WINDSURF, slots, type Prop } from "../layout";
import { look } from "../look";
import type { MaterialKey } from "./materials";
import { makeOlive, mulberry32 } from "./flora";
import { STONE_TILE_M } from "./textures";
import { worldPlanarUVs } from "./uv";
import { groundHeight } from "../terrain/height";
import { makeComputer } from "./computer";
import { makeChannelTable } from "./channels";
import { makeCoffeeBar, makeCounter, makeIsland, makeWallShelves } from "./kitchen";
import { makeBallRack, makeBarbellRack, makePlatePegs, makeSkis } from "./gym";
import { makeRug } from "./rug";
import { makeBarStool, makeCurvedBar } from "./bar";
import { makeArmchair, makeCoffeeTable, makeConsole, makeCurtains, makePithos, makeRemote, makeSideTable, makeSofa } from "./lounge";
import type { Work } from "@/content/types";

/** Outdoor shapes whose base follows the terrain (their `at[1]` is an offset above it). */
const GROUNDED = new Set<Prop["shape"]>(["marker", "olive", "planter", "lowwall", "stonewall"]);

/**
 * Simple props are built in code: lathe, extrude, box. Organic props
 * (glove, plants) come from `public/models/*.glb` when present
 * (M5, via `npm run models`); until then they use stand-in shapes so the
 * discoveries work in the greybox.
 */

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

/** Bookcase shelving, shared with build/books.ts: the first shelf board's top and the spacing. */
export const SHELF_BASE = 0.32;
export const SHELF_PITCH = 0.42;

export interface BuiltProp {
  id: string;
  object: THREE.Object3D;
  interactive: boolean;
}

export interface PropsResult {
  group: THREE.Group;
  built: BuiltProp[];
  /** Objects to raycast for discoveries. */
  pickables: THREE.Object3D[];
}

type Parts = Array<[MaterialKey | THREE.Material, THREE.BufferGeometry[]]>;

function assemble(parts: Parts, mats: Record<MaterialKey, THREE.Material>): THREE.Group {
  const g = new THREE.Group();
  for (const [key, geos] of parts) {
    const merged = geos.length === 1 ? geos[0]! : mergeGeometries(geos, false)!;
    const mat = typeof key === "string" ? mats[key] : key;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}

interface Extra {
  ink: THREE.Material;
  steel: THREE.Material;
  rubber: THREE.Material;
  bark: THREE.Material;
  canopy: THREE.Material;
  soil: THREE.Material;
  /** Vertex-coloured gelcoat for the windsurf boards. */
  boardPaint: THREE.Material;
  /** The works shown on the computer's desktop (title only). */
  apps: Pick<Work, "title">[];
}

function shape(p: Prop, mats: Record<MaterialKey, THREE.Material>, x: Extra): THREE.Object3D {
  const { ink, steel, rubber } = x;
  switch (p.shape) {
    case "olive": {
      const sc = Number(p.params?.scale ?? 1);
      const g = makeOlive(17 + p.id.length);
      const grp = new THREE.Group();
      const trunk = new THREE.Mesh(g.trunk, x.bark);
      const canopy = new THREE.Mesh(g.canopy, x.canopy);
      grp.add(trunk, canopy);
      grp.scale.setScalar(sc);
      return grp;
    }
    case "bougainvillea": {
      // A mass of magenta bracts with green leaves through it, lying along a
      // roof edge or beam (local X) and spilling outward (local +Z), with a
      // woody stem dropping from the origin to the ground.
      const len = Number(p.params?.length ?? 3), drop = Number(p.params?.drop ?? 3.5);
      const off = Number(p.params?.offset ?? 0);
      const rnd = mulberry32(Number(p.params?.seed ?? 1));
      const bract = new THREE.Color(look.materials.bougainvillea);
      const leaf = new THREE.Color(look.materials.bougainvilleaLeaf);
      const lobes: THREE.BufferGeometry[] = [];
      const c = new THREE.Color();
      const lobe = (x: number, y: number, z: number, r: number, green: boolean) => {
        const g = new THREE.IcosahedronGeometry(r, 1);
        const pos = g.attributes.position as THREE.BufferAttribute;
        const v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i);
          const k = 1 + (rnd() - 0.5) * 0.5;
          pos.setXYZ(i, v.x * k, v.y * k * 0.75, v.z * k);
        }
        g.translate(x, y, z);
        g.computeVertexNormals();
        c.copy(green ? leaf : bract).multiplyScalar(0.85 + rnd() * 0.3);
        const cols = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) cols.set([c.r, c.g, c.b], i * 3);
        g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
        lobes.push(g);
      };
      const n = Math.round(len * 3.5);
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0.5 : i / (n - 1);
        const x = off + (t - 0.5) * len + (rnd() - 0.5) * 0.3;
        // Along the top, then a fringe hanging over the edge.
        lobe(x, 0.25 + rnd() * 0.35, (rnd() - 0.3) * 0.5, 0.42 + rnd() * 0.3, rnd() < 0.3);
        if (rnd() < 0.7) lobe(x + (rnd() - 0.5) * 0.4, -0.35 - rnd() * 0.7, 0.45 + rnd() * 0.3, 0.32 + rnd() * 0.25, rnd() < 0.35);
      }
      const merged = mergeGeometries(lobes, false)!;
      for (const g of lobes) g.dispose();
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(merged, mats.bloom));
      // The stem: a chain of thin, slightly wandering cylinders down to the ground.
      const stem: THREE.BufferGeometry[] = [];
      const segs = Math.max(2, Math.round(drop / 0.8));
      let sx = 0, sz = 0.05;
      for (let i = 0; i < segs; i++) {
        const y0 = -(i * drop) / segs, y1 = -((i + 1) * drop) / segs;
        const nx = sx + (rnd() - 0.5) * 0.16, nz = sz + (rnd() - 0.5) * 0.16;
        const g = new THREE.CylinderGeometry(0.03 + i * 0.006, 0.035 + i * 0.006, Math.hypot(y0 - y1, nx - sx, nz - sz), 6, 1);
        // Stand the cylinder along +Z, then point it down the segment.
        g.rotateX(Math.PI / 2);
        g.lookAt(new THREE.Vector3(nx - sx, y1 - y0, nz - sz));
        g.translate((sx + nx) / 2, (y0 + y1) / 2, (sz + nz) / 2);
        stem.push(g);
        sx = nx; sz = nz;
      }
      const stemMesh = new THREE.Mesh(mergeGeometries(stem, false)!, x.bark);
      for (const g of stem) g.dispose();
      grp.add(stemMesh);
      return grp;
    }
    case "planter": {
      // A round dry-stone planter with a soil top, like the ones flanking the courtyard in Paros.
      const r = Number(p.params?.radius ?? 1.5);
      const ring = worldPlanarUVs(cyl(r, r * 1.02, 0.7, 0, 0.35, 0, 28), STONE_TILE_M);
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(ring, mats.stone));
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.12, r - 0.12, 0.06, 28), x.soil);
      soil.position.y = 0.69;
      grp.add(soil);
      return grp;
    }
    case "lowwall": {
      const len = Number(p.params?.length ?? 8), h = Number(p.params?.height ?? 0.9);
      return assemble([["plaster", [box(len, h, 0.3, 0, h / 2, 0)]], ["slab", [box(len + 0.06, 0.06, 0.4, 0, h + 0.03, 0)]]], mats);
    }
    case "stonewall": {
      const len = Number(p.params?.length ?? 8), h = Number(p.params?.height ?? 1);
      const g = worldPlanarUVs(box(len, h + 0.6, 0.6, 0, h / 2 - 0.3, 0), STONE_TILE_M);
      return assemble([["stone", [g]]], mats);
    }
    case "bench":
      return assemble([["oak", [box(1.8, 0.08, 0.5, 0, 0.44, 0), box(0.08, 0.44, 0.45, -0.8, 0.22, 0), box(0.08, 0.44, 0.45, 0.8, 0.22, 0)]]], mats);
    case "desk":
      return assemble([
        ["oak", [box(2.4, 0.06, 0.8, 0, 0.97, 0)]],
        ["plaster", [box(2.3, 0.94, 0.7, 0, 0.47, 0)]],
      ], mats);
    case "table":
      return assemble([["oak", [box(2.0, 0.05, 1.0, 0, 0.74, 0), cyl(0.04, 0.04, 0.72, -0.9, 0.36, -0.4), cyl(0.04, 0.04, 0.72, 0.9, 0.36, -0.4), cyl(0.04, 0.04, 0.72, -0.9, 0.36, 0.4), cyl(0.04, 0.04, 0.72, 0.9, 0.36, 0.4)]]], mats);
    case "workbench":
      return assemble([
        ["oak", [box(3.0, 0.08, 1.0, 0, 0.9, 0)]],
        ["concrete", [box(0.1, 0.86, 0.9, -1.4, 0.43, 0), box(0.1, 0.86, 0.9, 1.4, 0.43, 0), box(2.7, 0.05, 0.8, 0, 0.2, 0)]],
      ], mats);
    case "platform":
      return assemble([
        ["oak", [box(3.0, 0.1, 3.0, 0, 0.05, 0)]],
        [rubber, [box(0.9, 0.11, 3.0, -1.0, 0.055, 0), box(0.9, 0.11, 3.0, 1.0, 0.055, 0)]],
      ], mats);
    case "bar": {
      // Loaded barbell on the platform: sleeve + plates, lathe-ish via cylinders.
      const y = 0.225;
      const parts: THREE.BufferGeometry[] = [cyl(0.014, 0.014, 2.2, 0, y, 0)];
      parts[0]!.rotateZ(Math.PI / 2);
      const plates: THREE.BufferGeometry[] = [];
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const r = i === 0 ? 0.225 : i === 1 ? 0.225 : 0.19;
          const g = cyl(r, r, 0.05, side * (0.8 + i * 0.06), y, 0);
          g.rotateZ(Math.PI / 2);
          // rotateZ rotates around origin; re-translate.
          g.translate(0, 0, 0);
          plates.push(g);
        }
      }
      const grp = new THREE.Group();
      const barMesh = new THREE.Mesh(parts[0]!, steel);
      barMesh.castShadow = true;
      grp.add(barMesh);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const r = i < 2 ? 0.225 : 0.19;
          const geo = new THREE.CylinderGeometry(r, r, 0.05, 24);
          geo.rotateZ(Math.PI / 2);
          const m = new THREE.Mesh(geo, rubber);
          m.position.set(side * (0.8 + i * 0.06), y, 0);
          m.castShadow = true;
          grp.add(m);
        }
      }
      for (const g of plates) g.dispose();
      return grp;
    }
    case "drawer":
      return assemble([
        ["oak", [box(1.0, 0.5, 0.5, 0, 0.25, 0)]],
        ["frame", [box(0.9, 0.18, 0.02, 0, 0.16, 0.26), box(0.9, 0.18, 0.02, 0, 0.38, 0.26)]],
      ], mats);
    case "medal": {
      const g = new THREE.CylinderGeometry(0.045, 0.045, 0.006, 24);
      g.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: "#d4af37", metalness: 0.8, roughness: 0.3 }));
      m.position.set(0, 0.06, 0.3);
      return m;
    }
    case "bowl": {
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        pts.push(new THREE.Vector2(0.04 + 0.16 * Math.sin((t * Math.PI) / 2), t * 0.14));
      }
      const g = new THREE.LatheGeometry(pts, 24);
      // On the floor in the corner, no stand.
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(g, mats.plaster));
      const chalk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 16), mats.mat);
      chalk.position.y = 0.1;
      grp.add(chalk);
      return grp;
    }
    case "note":
      return new THREE.Mesh(box(0.21, 0.004, 0.297), mats.mat);
    case "book":
      return assemble([["frame", [box(0.13, 0.03, 0.2)]], ["mat", [box(0.125, 0.026, 0.195, 0.004, 0, 0)]]], mats);
    case "canister": {
      const g = new THREE.Group();
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.035, 24), steel);
      c.position.y = 0.0175;
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.004, 24), steel);
      lid.position.y = 0.037;
      g.add(c, lid);
      return g;
    }
    case "glove": {
      // Stand-in until the CC0 model lands.
      const g = new THREE.Group();
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.14), ink);
      g.add(palm);
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 0.08), ink);
        f.position.set(-0.04 + i * 0.026, 0, 0.1);
        g.add(f);
      }
      return g;
    }
    case "railing": {
      const len = Number(p.params?.length ?? 12);
      const posts: THREE.BufferGeometry[] = [];
      for (let x = -len / 2; x <= len / 2 + 1e-6; x += 1.5) posts.push(box(0.05, 1.05, 0.05, x, 0.525, 0));
      const rails = [box(len, 0.06, 0.06, 0, 1.05, 0), box(len, 0.03, 0.03, 0, 0.6, 0)];
      return assemble([[steel, posts], ["oak", rails]], mats);
    }
    case "marker": {
      const grp = assemble([["concrete", [box(0.3, 1.1, 0.3, 0, 0.55, 0)]]], mats);
      grp.userData.label = String(p.params?.label ?? "");
      return grp;
    }
    case "line": {
      const g = new THREE.PlaneGeometry(0.6, 3.6);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, mats.mat);
      m.receiveShadow = true;
      return m;
    }
    case "partition":
      return assemble([["plaster", [box(4.0, 2.6, 0.2, 0, 1.3, 0)]]], mats);
    case "channeltable":
      return makeChannelTable(p, mats);
    case "computer":
      return makeComputer(mats, x.apps);
    case "counter":
      return makeCounter(mats);
    case "island":
      return makeIsland(mats);
    case "wallshelves":
      return makeWallShelves(mats);
    case "coffeebar":
      return makeCoffeeBar(mats);
    case "sofa":
      return makeSofa(p, mats);
    case "armchair":
      return makeArmchair(p, mats);
    case "coffeetable":
      return makeCoffeeTable(mats);
    case "sidetable":
      return makeSideTable(mats);
    case "rug":
      return makeRug(p);
    case "console":
      return makeConsole(p, mats);
    case "pithos": {
      const jar = makePithos(p);
      if (!p.params?.olive) return jar;
      // A young olive growing from the neck: the courtyard tree at about a
      // quarter size, a little shallower front to back so it keeps off the wall.
      const h = Number(p.params?.height ?? 0.9);
      const g = makeOlive(29 + p.id.length);
      const tree = new THREE.Group();
      tree.add(new THREE.Mesh(g.trunk, x.bark), new THREE.Mesh(g.canopy, x.canopy));
      tree.scale.set(0.26, 0.26, 0.2);
      tree.position.y = h - 0.02;
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.15, h * 0.15, 0.02, 16), x.soil);
      soil.position.y = h * 0.97;
      jar.add(tree, soil);
      return jar;
    }
    case "curtains":
      return makeCurtains(p, mats);
    case "remote":
      return makeRemote();
    case "windsurf":
      return makeWindsurf(p, x);
    case "ballrack":
      return makeBallRack({ steel, rubber, paint: x.boardPaint });
    case "barbellrack":
      return makeBarbellRack({ steel, rubber, paint: x.boardPaint });
    case "curvedbar":
      return makeCurvedBar(mats, { steel, paint: x.boardPaint });
    case "barstool":
      return makeBarStool({ steel, paint: x.boardPaint });
    case "skis":
      return makeSkis({ steel, rubber, paint: x.boardPaint });
    case "platepegs":
      return makePlatePegs({ steel, rubber, paint: x.boardPaint }, String(p.params?.stack ?? "0"));
    case "bookshelf": {
      // A floor-to-cornice oak bookcase: two uprights, a back board, a
      // plinth, `shelves` boards spaced by SHELF_PITCH from SHELF_BASE, and a
      // moulded cornice on top. The books are added by build/books.ts, which
      // reads the same numbers.
      const w = Number(p.params?.width ?? 3), n = Number(p.params?.shelves ?? 4);
      const d = BOOKSHELF_D, t = 0.035;
      const h = SHELF_BASE + n * SHELF_PITCH;
      const boards: THREE.BufferGeometry[] = [
        box(t, h, d, -w / 2 + t / 2, h / 2, 0),
        box(t, h, d, w / 2 - t / 2, h / 2, 0),
        box(w, t, d, 0, h - t / 2, 0),
        box(w + 0.04, 0.1, d + 0.02, 0, 0.05, 0.01),
        // The cornice: two stepped boards over the top, proud of the face.
        box(w + 0.06, 0.05, d + 0.04, 0, h + 0.025, 0.02),
        box(w + 0.12, 0.05, d + 0.08, 0, h + 0.075, 0.04),
      ];
      for (let i = 0; i < n; i++) boards.push(box(w - 2 * t, t, d - 0.02, 0, SHELF_BASE + i * SHELF_PITCH - t / 2, 0));
      // A centre upright on wide cases, so the long shelves don't read as sagging.
      if (w > 4) boards.push(box(t, h - 0.1 - t, d - 0.02, 0, 0.1 + (h - 0.1 - t) / 2, 0));
      return assemble([["oak", boards], ["frame", [box(w - 2 * t, h - 0.1, 0.012, 0, 0.1 + (h - 0.1) / 2, -d / 2 + 0.012)]]], mats);
    }
  }
}

/**
 * A freeride windsurf board leaning against a wall. The plan is a rounded
 * outline extruded with a bevel, so the rails round off and the nose kicks
 * up; the hull is `params.hull`, the deck a second coat in `params.deck`
 * over an EVA pad (`params.pad`) with two pairs of footstraps, a mast foot
 * in the track and a swept fin at the tail. The tail sits on the floor at
 * local +Z (into the room) and the nose rests on the wall at local −Z,
 * `WINDSURF.lean` back, so the footprint is `WINDSURF.width × lean`.
 */
function makeWindsurf(p: Prop, x: Extra): THREE.Object3D {
  const { length: L, width: W, lean } = WINDSURF;
  // One vertex-coloured mesh per board, so each costs a single draw call.
  const hullColor = new THREE.Color(String(p.params?.hull ?? "#d9432c"));
  const deckColor = new THREE.Color(String(p.params?.deck ?? "#f1ece2"));
  const padColor = new THREE.Color(String(p.params?.pad ?? "#2a2a2c"));
  const inkColor = new THREE.Color("#1c1b1a");
  const parts: THREE.BufferGeometry[] = [];
  const paint = (src: THREE.BufferGeometry, c: THREE.Color) => {
    // The extrusions are non-indexed and the primitives indexed; merging needs one or the other.
    const g = src.index ? src.toNonIndexed() : src;
    if (g !== src) src.dispose();
    const n = g.getAttribute("position").count;
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) cols.set([c.r, c.g, c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    parts.push(g);
  };
  const grp = new THREE.Group();

  // Plan, tail at y 0 and nose at y L: a squared-off tail, the widest point
  // just aft of the middle, and a blunt rounded nose.
  const hw = W / 2;
  const plan = new THREE.Shape();
  plan.moveTo(-hw * 0.62, 0);
  plan.lineTo(hw * 0.62, 0);
  plan.quadraticCurveTo(hw * 1.02, L * 0.05, hw, L * 0.42);
  plan.quadraticCurveTo(hw * 0.96, L * 0.8, hw * 0.3, L * 0.985);
  plan.quadraticCurveTo(0, L * 1.005, -hw * 0.3, L * 0.985);
  plan.quadraticCurveTo(-hw * 0.96, L * 0.8, -hw, L * 0.42);
  plan.quadraticCurveTo(-hw * 1.02, L * 0.05, -hw * 0.62, 0);
  const bevel = 0.035;
  const core = 0.05;
  const body = new THREE.ExtrudeGeometry(plan, { depth: core, steps: 1, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 12 });
  body.translate(0, 0, -core / 2);
  body.computeVertexNormals();
  const deckZ = core / 2 + bevel;
  // The deck coat: the same plan, a touch inside the rail, as a thin cap.
  const cap = new THREE.ShapeGeometry(plan, 12);
  cap.scale(0.9, 0.97, 1);
  cap.translate(0, L * 0.015, deckZ + 0.002);
  // The EVA tail pad: two lobes under the straps, inside the rail, joined
  // across the tail; the mast track is a slot up the centre line ahead of it.
  const padShape = new THREE.Shape();
  padShape.moveTo(-hw * 0.5, 0.05);
  padShape.lineTo(hw * 0.5, 0.05);
  padShape.quadraticCurveTo(hw * 0.88, L * 0.1, hw * 0.82, L * 0.3);
  padShape.lineTo(hw * 0.7, L * 0.5);
  padShape.lineTo(hw * 0.25, L * 0.5);
  padShape.lineTo(hw * 0.2, L * 0.2);
  padShape.lineTo(-hw * 0.2, L * 0.2);
  padShape.lineTo(-hw * 0.25, L * 0.5);
  padShape.lineTo(-hw * 0.7, L * 0.5);
  padShape.lineTo(-hw * 0.82, L * 0.3);
  padShape.quadraticCurveTo(-hw * 0.88, L * 0.1, -hw * 0.5, 0.05);
  const padGeo = new THREE.ShapeGeometry(padShape, 6);
  padGeo.translate(0, 0, deckZ + 0.004);
  const track = new THREE.PlaneGeometry(0.04, L * 0.16);
  track.translate(0, L * 0.6, deckZ + 0.004);
  const straps: THREE.BufferGeometry[] = [];
  for (const [fy, side] of [[L * 0.18, 1], [L * 0.18, -1], [L * 0.38, 1], [L * 0.38, -1]] as const) {
    // A half ring drawn in XY, stood up so it arches over the deck (+Z) with its feet across the board.
    const g = new THREE.TorusGeometry(0.07, 0.012, 6, 12, Math.PI);
    g.rotateX(Math.PI / 2);
    g.translate(side * hw * 0.55, fy, deckZ + 0.004);
    straps.push(g);
  }
  straps.push(track);
  const foot = new THREE.CylinderGeometry(0.028, 0.034, 0.04, 12);
  foot.rotateX(Math.PI / 2);
  foot.translate(0, L * 0.6, deckZ + 0.02);
  straps.push(foot);
  // The fin: a swept blade under the tail, pointing at the wall.
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(0.16, 0);
  finShape.quadraticCurveTo(0.14, 0.2, 0.06, 0.34);
  finShape.lineTo(0.02, 0.34);
  finShape.quadraticCurveTo(0.03, 0.16, 0, 0);
  const fin = new THREE.ExtrudeGeometry(finShape, { depth: 0.012, bevelEnabled: false });
  // Drawn in XY with the chord along +X and the span up +Y. Tip the span
  // under the hull (+Y → −Z), then turn the chord along the board (+X → +Y);
  // the thickness ends up along −X, so centre it.
  fin.rotateX(-Math.PI / 2);
  fin.rotateZ(Math.PI / 2);
  fin.translate(0.006, 0.12, -(core / 2 + bevel));

  paint(body, hullColor);
  paint(cap, deckColor);
  paint(padGeo, padColor);
  for (const g of straps) paint(g, inkColor);
  paint(fin, inkColor);
  const merged = mergeGeometries(parts, false)!;
  for (const g of parts) g.dispose();
  const board = new THREE.Mesh(merged, x.boardPaint);
  // Lean: the tail rests on its edge on the floor at local +Z and the nose
  // tips back until the hull touches the wall at local −Z, `lean` behind it.
  const t = core / 2 + bevel;
  const a = Math.asin(lean / L);
  board.rotation.x = -a;
  board.position.set(0, t * Math.sin(a), lean / 2 + t * Math.cos(a));
  grp.add(board);
  return grp;
}

export function buildProps(list: Prop[], mats: Record<MaterialKey, THREE.Material>, apps: Pick<Work, "title">[] = []): PropsResult {
  const group = new THREE.Group();
  group.name = "props";
  const ink = new THREE.MeshStandardMaterial({ color: "#1c1b1a", roughness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({ color: "#8f9296", metalness: 0.8, roughness: 0.35 });
  const rubber = new THREE.MeshStandardMaterial({ color: "#1f1f21", roughness: 0.95 });
  const bark = new THREE.MeshStandardMaterial({ color: look.terrain.bark, roughness: 1 });
  const canopy = new THREE.MeshStandardMaterial({ color: look.terrain.olive, roughness: 1 });
  const soil = new THREE.MeshStandardMaterial({ color: look.terrain.soilDark, roughness: 1 });
  const boardPaint = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.45, metalness: 0.02 });
  const extra: Extra = { ink, steel, rubber, bark, canopy, soil, boardPaint, apps };
  const built: BuiltProp[] = [];
  const pickables: THREE.Object3D[] = [];
  for (const p of list) {
    const obj = shape(p, mats, extra);
    obj.name = `prop:${p.id}`;
    const y = GROUNDED.has(p.shape) ? p.at[1] + groundHeight(p.at[0], p.at[2]) : p.at[1];
    obj.position.set(p.at[0], y, p.at[2]);
    obj.rotation.y = ((p.yaw ?? 0) * Math.PI) / 180;
    obj.userData.propId = p.id;
    obj.traverse((o) => {
      o.userData.propId = p.id;
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    group.add(obj);
    built.push({ id: p.id, object: obj, interactive: !!p.interactive });
    if (p.interactive) pickables.push(obj);
  }
  // Plinths for the workshop projects.
  const plinthGeos: THREE.BufferGeometry[] = [];
  for (const s of slots) {
    if (s.kind !== "plinth") continue;
    plinthGeos.push(box(s.size[0], 0.95, s.size[1], s.at[0], 0.475, s.at[2]));
  }
  if (plinthGeos.length) {
    const mesh = new THREE.Mesh(mergeGeometries(plinthGeos, false)!, mats.plaster);
    mesh.name = "plinths";
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return { group, built, pickables };
}
