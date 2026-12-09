import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BOAT, DOCK, dockHeight } from "../layout";
import { look } from "../look";
import { groundHeight } from "../terrain/height";
import type { MaterialKey } from "./materials";

/**
 * The jetty and the sailboat moored at its end. Both are built from the data
 * in `layout.ts` (`DOCK`, `BOAT`); the deck's walkable height is
 * `dockHeight`, so the planks and the camera always agree. The boat rides at
 * the water line and rocks gently; the deck is a single mesh the engine can
 * raycast for tap-to-walk.
 */

export interface Dock {
  group: THREE.Group;
  /** The deck planks, one mesh, for picking. */
  deck: THREE.Mesh;
  update(dt: number): void;
  applyLook(): void;
}

const _m = new THREE.Matrix4();
function box(w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(_m.makeTranslation(x, y, z));
  return g;
}

/** A thin cylinder from `a` to `b` (a stay, a rope, a boom). */
function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 6): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1);
  g.rotateX(Math.PI / 2);
  const dir = new THREE.Vector3().subVectors(b, a).normalize();
  g.lookAt(dir);
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

const PLANK_W = 0.14;
const PLANK_GAP = 0.025;
const PLANK_T = 0.05;
const POST = 0.2;

export function buildDock(mats: Record<MaterialKey, THREE.Material>): Dock {
  const group = new THREE.Group();
  group.name = "dock";
  const { z, x0, x1, width, deckY, flatFromX } = DOCK;
  const half = width / 2;

  /* ── Deck: planks across, following the ramp down from the gravel ─── */
  const planks: THREE.BufferGeometry[] = [];
  for (let x = x0 - PLANK_W / 2; x >= x1 + PLANK_W / 2 - 1e-6; x -= PLANK_W + PLANK_GAP) {
    const slope = (dockHeight(x + 0.05) - dockHeight(x - 0.05)) / 0.1;
    const g = new THREE.BoxGeometry(PLANK_W, PLANK_T, width);
    g.rotateZ(Math.atan(slope));
    g.translate(x, dockHeight(x) - PLANK_T / 2, z);
    planks.push(g);
  }
  const deck = new THREE.Mesh(mergeGeometries(planks, false)!, mats.dock);
  for (const g of planks) g.dispose();
  deck.name = "dock-deck";
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  /* ── Structure: two stringers under the planks, posts in pairs ────── */
  const timber: THREE.BufferGeometry[] = [];
  for (const dz of [-(half - 0.22), half - 0.22]) {
    // The level run.
    timber.push(box(flatFromX - x1 + 0.3, 0.22, 0.14, (flatFromX + x1) / 2, deckY - PLANK_T - 0.11, z + dz));
    // The ramp: one beam tilted to the slope.
    const dx = x0 - flatFromX, dy = 0 - deckY;
    const g = new THREE.BoxGeometry(Math.hypot(dx, dy), 0.22, 0.14);
    g.rotateZ(Math.atan2(dy, dx));
    g.translate((x0 + flatFromX) / 2, deckY / 2 - PLANK_T - 0.11, z + dz);
    timber.push(g);
  }
  // Posts every 3 m from the ramp's foot to the end, standing on the seabed
  // and up past the deck as bollards; the last pair marks the end.
  const postXs: number[] = [];
  for (let x = flatFromX - 0.4; x > x1 + 1.2; x -= 3) postXs.push(x);
  postXs.push(x1 + 0.3);
  for (const x of postXs) {
    for (const dz of [-(half - 0.12), half - 0.12]) {
      const bottom = groundHeight(x, z + dz) - 0.6;
      const top = dockHeight(x) + 0.55;
      timber.push(box(POST, top - bottom, POST, x, (top + bottom) / 2, z + dz));
    }
  }
  // Cross-braces under the deck at each post pair.
  for (const x of postXs) timber.push(box(0.12, 0.16, width - 0.2, x, dockHeight(x) - PLANK_T - 0.3, z));
  // Two short posts where the ramp meets the gravel.
  for (const dz of [-(half - 0.12), half - 0.12]) timber.push(box(POST, 1.2, POST, x0 - 0.15, dockHeight(x0 - 0.15) - 0.05, z + dz));
  const frame = new THREE.Mesh(mergeGeometries(timber, false)!, mats.dock);
  for (const g of timber) g.dispose();
  frame.name = "dock-frame";
  frame.castShadow = true;
  frame.receiveShadow = true;
  group.add(frame);

  /* ── The sailboat ─────────────────────────────────────────────────── */
  const boat = new THREE.Group();
  boat.name = "sailboat";
  const L = BOAT.length, hb = BOAT.beam / 2;
  // Plan of the deck, bow to −X (west). The extrude's bevel flares the hull
  // out below the gunwale and rounds it into the keel; the shape itself is
  // the deck outline, a little inside the widest beam.
  const bevel = 0.3;
  const dh = hb - bevel;
  const plan = new THREE.Shape();
  plan.moveTo(-L / 2, 0);
  plan.quadraticCurveTo(-L * 0.22, dh, L * 0.12, dh);
  plan.quadraticCurveTo(L * 0.36, dh * 0.96, L / 2, dh * 0.62);
  plan.lineTo(L / 2, -dh * 0.62);
  plan.quadraticCurveTo(L * 0.36, -dh * 0.96, L * 0.12, -dh);
  plan.quadraticCurveTo(-L * 0.22, -dh, -L / 2, 0);
  const hullGeo = new THREE.ExtrudeGeometry(plan, {
    depth: 0.4,
    steps: 4,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 10,
  });
  // Extruded along +Z; stand it up so the deck faces +Y and the keel hangs below.
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.computeVertexNormals();
  const hullPos = hullGeo.attributes.position as THREE.BufferAttribute;
  const hullColors = new Float32Array(hullPos.count * 3);
  hullGeo.setAttribute("color", new THREE.BufferAttribute(hullColors, 3));
  const hullMat = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.4, metalness: 0 });
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  boat.add(hull);
  // The deck top is at y = +bevel; the water line sits 0.35 below the origin.
  const deckTop = bevel;
  const waterline = -0.35;
  const paintHull = () => {
    const white = new THREE.Color(look.materials.hull);
    const blue = new THREE.Color(look.materials.hullBottom);
    for (let i = 0; i < hullPos.count; i++) {
      const c = hullPos.getY(i) < waterline + 0.1 ? blue : white;
      hullColors[i * 3] = c.r;
      hullColors[i * 3 + 1] = c.g;
      hullColors[i * 3 + 2] = c.b;
    }
    (hullGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  };
  paintHull();

  const fittings: THREE.BufferGeometry[] = [];
  const canvas: THREE.BufferGeometry[] = [];
  const dark: THREE.BufferGeometry[] = [];
  // Cabin trunk amidships, the cockpit well aft.
  fittings.push(box(1.9, 0.42, 1.2, -0.1, deckTop + 0.21, 0));
  fittings.push(box(1.7, 0.08, 1.0, -0.1, deckTop + 0.46, 0));
  dark.push(box(1.5, 0.03, 1.0, L * 0.3, deckTop + 0.015, 0));
  // Mast, boom, and the mainsail furled along the boom under its cover.
  const mastX = -0.9, mastH = 7.2;
  const mastFoot = new THREE.Vector3(mastX, deckTop, 0);
  const mastHead = new THREE.Vector3(mastX, deckTop + mastH, 0);
  fittings.push(rod(mastFoot, mastHead, 0.05, 8));
  const boomY = deckTop + 1.05;
  fittings.push(rod(new THREE.Vector3(mastX, boomY, 0), new THREE.Vector3(mastX + 2.7, boomY, 0), 0.035));
  {
    const furl = new THREE.CapsuleGeometry(0.12, 2.3, 4, 10);
    furl.rotateZ(Math.PI / 2);
    furl.translate(mastX + 1.4, boomY + 0.12, 0);
    canvas.push(furl);
  }
  // Forestay with the jib rolled on it, backstay, shrouds.
  const bow = new THREE.Vector3(-L / 2 + 0.15, deckTop + 0.05, 0);
  const stern = new THREE.Vector3(L / 2 - 0.1, deckTop + 0.05, 0);
  fittings.push(rod(bow, mastHead, 0.012));
  fittings.push(rod(stern, mastHead, 0.012));
  for (const s of [-1, 1]) fittings.push(rod(new THREE.Vector3(mastX + 0.1, deckTop, s * (dh - 0.05)), mastHead, 0.01));
  canvas.push(rod(new THREE.Vector3().lerpVectors(bow, mastHead, 0.06), new THREE.Vector3().lerpVectors(bow, mastHead, 0.9), 0.06, 8));
  // Tiller and a pair of cleats.
  fittings.push(rod(new THREE.Vector3(L / 2 - 0.2, deckTop + 0.12, 0), new THREE.Vector3(L * 0.22, deckTop + 0.3, 0), 0.025));
  for (const x of [-L / 2 + 0.5, L / 2 - 0.45]) fittings.push(box(0.22, 0.06, 0.06, x, deckTop + 0.03, 0));

  const fittingsMesh = new THREE.Mesh(mergeGeometries(fittings, false)!, mats.mat);
  for (const g of fittings) g.dispose();
  fittingsMesh.castShadow = true;
  fittingsMesh.receiveShadow = true;
  const canvasMesh = new THREE.Mesh(mergeGeometries(canvas, false)!, mats.sail);
  for (const g of canvas) g.dispose();
  canvasMesh.castShadow = true;
  canvasMesh.receiveShadow = true;
  const darkMesh = new THREE.Mesh(mergeGeometries(dark, false)!, mats.charcoal);
  for (const g of dark) g.dispose();
  boat.add(fittingsMesh, canvasMesh, darkMesh);

  const boatY = () => look.water.level - waterline;
  boat.position.set(BOAT.at[0], boatY(), BOAT.at[1]);
  boat.rotation.y = THREE.MathUtils.degToRad(BOAT.yawDeg);
  group.add(boat);

  // Mooring lines from the bow and the stern to the nearest bollards. The
  // boat's bob is a few centimetres, so the lines stay where they are tied.
  {
    const yaw = boat.rotation.y;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const cleat = (lx: number) => new THREE.Vector3(BOAT.at[0] + lx * c, boatY() + deckTop + 0.06, BOAT.at[1] - lx * s);
    const ropes: THREE.BufferGeometry[] = [];
    const near = (px: number) => postXs.reduce((best, x) => (Math.abs(x - px) < Math.abs(best - px) ? x : best), postXs[0]!);
    for (const lx of [-L / 2 + 0.5, L / 2 - 0.45]) {
      const from = cleat(lx);
      const px = near(from.x);
      const to = new THREE.Vector3(px, dockHeight(px) + 0.45, z - (half - 0.12));
      const mid = new THREE.Vector3().lerpVectors(from, to, 0.5);
      mid.y -= 0.25;
      const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
      ropes.push(new THREE.TubeGeometry(curve, 10, 0.016, 5, false));
    }
    const ropeMesh = new THREE.Mesh(mergeGeometries(ropes, false)!, mats.reed);
    for (const g of ropes) g.dispose();
    ropeMesh.name = "mooring";
    group.add(ropeMesh);
  }

  let t = 0;
  return {
    group,
    deck,
    update(dt) {
      t += dt;
      // A moored boat's slow roll and a little pitch, riding a small swell.
      boat.rotation.z = Math.sin(t * 0.9) * 0.028;
      boat.rotation.x = Math.sin(t * 0.63 + 1.2) * 0.012;
      boat.position.y = boatY() + Math.sin(t * 1.15) * 0.045;
    },
    applyLook() {
      paintHull();
    },
  };
}
