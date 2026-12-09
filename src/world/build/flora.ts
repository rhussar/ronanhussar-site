import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Low-poly Mediterranean flora and rock, built once and instanced. Shared by
 * the terrain (hillside olives, scrub, boulders) and the props builder
 * (the courtyard planters' olives), so every olive on the island matches.
 */

const _m = new THREE.Matrix4();

/** Deterministic pseudo-random for repeatable placement in test mode. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Jitter every vertex of a geometry radially so spheres read as rock or foliage. */
function roughen(g: THREE.BufferGeometry, amount: number, rnd: () => number): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const r = 1 + (rnd() - 0.5) * 2 * amount;
    p.setXYZ(i, v.x * r, v.y * r, v.z * r);
  }
  g.computeVertexNormals();
  return g;
}

/** A boulder: a roughened icosahedron, unit-ish size, sitting on Y 0. */
export function makeBoulder(seed = 7): THREE.BufferGeometry {
  const rnd = mulberry32(seed);
  const g = roughen(new THREE.IcosahedronGeometry(0.6, 1), 0.22, rnd);
  g.scale(1, 0.72, 1);
  g.translate(0, 0.25, 0);
  return g;
}

/** A scrub bush (phrygana): a squashed, roughened sphere with a flat foot. */
export function makeScrub(seed = 11): THREE.BufferGeometry {
  const rnd = mulberry32(seed);
  const g = roughen(new THREE.IcosahedronGeometry(0.5, 1), 0.16, rnd);
  g.scale(1, 0.62, 1);
  g.translate(0, 0.22, 0);
  return g;
}

export interface OliveGeometry {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
}

/**
 * An olive tree about 4 m tall: a leaning, tapered trunk that forks, and a
 * canopy of four roughened lobes. Trunk and canopy are separate so they can
 * take different materials while sharing one instance matrix.
 */
export function makeOlive(seed = 3): OliveGeometry {
  const rnd = mulberry32(seed);
  const trunkParts: THREE.BufferGeometry[] = [];
  const main = new THREE.CylinderGeometry(0.13, 0.22, 1.7, 7, 1);
  main.applyMatrix4(_m.makeRotationZ(0.12)).applyMatrix4(_m.makeTranslation(0.05, 0.85, 0));
  trunkParts.push(main);
  const limbs: Array<[number, number, number]> = [[0.5, 0.3, 0.1], [-0.4, -0.2, 0.35], [0.1, 0.55, -0.4]];
  for (const [rz, rx, dz] of limbs) {
    const limb = new THREE.CylinderGeometry(0.05, 0.11, 1.4, 6, 1);
    limb.applyMatrix4(_m.makeRotationX(rx)).applyMatrix4(_m.makeRotationZ(rz)).applyMatrix4(_m.makeTranslation(0.05 + rz * 0.6, 2.2, dz));
    trunkParts.push(limb);
  }
  const trunk = mergeGeometries(trunkParts, false)!;
  for (const g of trunkParts) g.dispose();
  trunk.computeVertexNormals();

  const lobes: THREE.BufferGeometry[] = [];
  const at: Array<[number, number, number, number]> = [
    [0, 3.0, 0, 1.5],
    [0.9, 2.7, 0.3, 1.15],
    [-0.8, 2.85, 0.4, 1.05],
    [0.15, 2.7, -0.9, 1.1],
    [0.2, 3.7, 0.1, 1.0],
  ];
  for (const [x, y, z, r] of at) {
    const l = roughen(new THREE.IcosahedronGeometry(r, 1), 0.18, rnd);
    l.scale(1.15, 0.8, 1.15);
    l.translate(x, y, z);
    lobes.push(l);
  }
  const canopy = mergeGeometries(lobes, false)!;
  for (const g of lobes) g.dispose();
  canopy.computeVertexNormals();
  return { trunk, canopy };
}
