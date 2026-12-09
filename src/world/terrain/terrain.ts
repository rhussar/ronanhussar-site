import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { look } from "../look";
import { DOCK, DOCK_GAP } from "../layout";
import { ISLAND, fbm, groundHeight, onTerrace, pathMask, terraceMask } from "./height";
import { makeBoulder, makeOlive, makeScrub, mulberry32 } from "../build/flora";
import { STONE_TILE_M } from "../build/textures";
import { worldPlanarUVs } from "../build/uv";
import type { MaterialKey } from "../build/materials";

export { ISLAND, canStand, groundHeight, onTerrace, walkHeight } from "./height";

/**
 * The island. A vertex-coloured ground in two resolutions (a fine mesh around
 * the villa, a coarse one out to the far coast), a dry-stone sea wall, and
 * instanced boulders, scrub, dry grass and olive trees scattered by noise
 * over the hillside. Everything derives from `height.ts`, so the camera and
 * the flora always agree about where the ground is.
 */

export { mulberry32 };

interface Instanced {
  mesh: THREE.InstancedMesh;
  /** Per-instance 0..1 mix and brightness, kept so the look panel can recolour. */
  mix: Float32Array;
  bright: Float32Array;
  placed: number;
}

export interface Terrain {
  group: THREE.Group;
  ground: THREE.Mesh;
  grass: THREE.InstancedMesh | null;
  /** Scales the density of grass and scrub together (quality tiers). */
  setGrassDensity(d: number): void;
  update(dt: number): void;
  applyLook(): void;
}

/** The fine mesh covers the island a visitor can reach; `canStand` keeps them just inside it. */
const NEAR: [number, number, number, number] = ISLAND;

/** Slope magnitude from finite differences (0 flat, ~1 at 45°). */
function slopeAt(x: number, z: number): number {
  const e = 0.6;
  const dx = groundHeight(x + e, z) - groundHeight(x - e, z);
  const dz = groundHeight(x, z + e) - groundHeight(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

export function buildTerrain(grassDensity: number, mats: Record<MaterialKey, THREE.Material>, seed = 1): Terrain {
  const group = new THREE.Group();
  group.name = "terrain";

  /* ── Ground ──────────────────────────────────────────────────────── */
  const soil = new THREE.Color(), soilDark = new THREE.Color(), rock = new THREE.Color(), rockDark = new THREE.Color();
  const gravel = new THREE.Color(), chalk = new THREE.Color(), scrubDark = new THREE.Color(), water = new THREE.Color();
  const farCoast = new THREE.Color();
  const c = new THREE.Color(), c2 = new THREE.Color();
  const readLook = () => {
    soil.set(look.terrain.soil);
    soilDark.set(look.terrain.soilDark);
    rock.set(look.terrain.rock);
    rockDark.set(look.terrain.rockDark);
    gravel.set(look.terrain.gravel);
    chalk.set(look.terrain.chalk);
    scrubDark.set(look.terrain.scrubDark);
    water.set(look.water.deep);
    farCoast.set(look.terrain.farCoast);
  };
  /** Ground colour at a vertex. */
  const colourAt = (x: number, z: number, y: number, out: THREE.Color) => {
    const n = fbm(x * 0.09, z * 0.09);
    const n2 = fbm(x * 0.32 + 5, z * 0.32 + 2);
    const slope = slopeAt(x, z);
    out.copy(soil).lerp(soilDark, THREE.MathUtils.smoothstep(n, 0.35, 0.7) * 0.7);
    // Scrub shade: the ground under bushes is darker.
    out.lerp(scrubDark, THREE.MathUtils.smoothstep(fbm(x * 0.12, z * 0.12), 0.5, 0.75) * 0.35);
    // Chalky patches on gentle ground.
    out.lerp(chalk, THREE.MathUtils.smoothstep(n2, 0.68, 0.85) * (1 - THREE.MathUtils.smoothstep(slope, 0.2, 0.5)));
    // Rock where it's steep, and on the shore. Only the true cliff faces
    // (steeper than about 35°) take horizontal beds, a pale ledge along the
    // top of each and a darker recess beneath, so they read as bedded rock;
    // the hillside itself stays soil and scrub, smooth-shaded.
    const rocky = Math.max(THREE.MathUtils.smoothstep(slope, 0.32, 0.75), x < -13.5 ? THREE.MathUtils.smoothstep(-x, 13.5, 17) : 0);
    const cliff = THREE.MathUtils.smoothstep(slope, 0.7, 1.0);
    const bedPhase = (y * 0.65 + fbm(x * 0.05, z * 0.05) * 1.5) % 1;
    const phase = bedPhase < 0 ? bedPhase + 1 : bedPhase;
    const ledge = 1 - THREE.MathUtils.smoothstep(phase, 0.0, 0.18);
    const recess = THREE.MathUtils.smoothstep(phase, 0.55, 0.75) * (1 - THREE.MathUtils.smoothstep(phase, 0.9, 1.0));
    c2.copy(rock).lerp(rockDark, THREE.MathUtils.smoothstep(n2, 0.35, 0.65)).lerp(chalk, ledge * 0.5 * cliff).lerp(rockDark, recess * cliff);
    out.lerp(c2, rocky);
    // Under the water: darken toward the deep colour so the shallows read.
    if (y < look.water.level) out.lerp(water, THREE.MathUtils.smoothstep(look.water.level - y, 0, 3) * 0.85);
    // The terrace and the path are gravel.
    const t = terraceMask(x, z);
    out.lerp(gravel, t);
    out.lerp(gravel, (1 - pathMask(x, z)) * 0.95);
    // The far coast is a muted grey-mauve before the fog softens it further.
    if (x < -150) out.lerp(farCoast, THREE.MathUtils.smoothstep(-x, 150, 260) * 0.85);
    // Subtle per-vertex variation so flat areas never read as one fill.
    out.multiplyScalar(0.95 + n2 * 0.1);
  };

  const makeGround = (bounds: [number, number, number, number], cell: number, sink?: [number, number, number, number]) => {
    const [x0, z0, x1, z1] = bounds;
    const w = x1 - x0, d = z1 - z0;
    const geo = new THREE.PlaneGeometry(w, d, Math.round(w / cell), Math.round(d / cell));
    geo.rotateX(-Math.PI / 2);
    geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const paint = () => {
      readLook();
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        let y = groundHeight(x, z);
        if (sink && x > sink[0] && x < sink[2] && z > sink[1] && z < sink[3]) y -= 1.5;
        pos.setY(i, y);
        colourAt(x, z, y, c);
        colors.set([c.r, c.g, c.b], i * 3);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    };
    paint();
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    // World-space UVs so the fine grain tiles at a fixed size on both meshes.
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 3, pos.getZ(i) / 3);
    return { geo, paint };
  };
  const groundMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    map: (mats.gravel as THREE.MeshStandardMaterial).map,
  });
  const near = makeGround(NEAR, 1.25);
  const ground = new THREE.Mesh(near.geo, groundMat);
  ground.name = "ground";
  ground.receiveShadow = true;
  ground.position.y = -0.02;
  group.add(ground);
  // A middle ring at 3 m cells carries the headland and the cove's arms,
  // which are looked at from the terrace; the 10 m backdrop is for the far
  // coast only. Each coarser mesh is sunk under the finer one it surrounds.
  const MID: [number, number, number, number] = [-300, -300, 300, 300];
  const mid = makeGround(MID, 3, NEAR);
  const midMesh = new THREE.Mesh(mid.geo, groundMat);
  midMesh.name = "ground-mid";
  midMesh.receiveShadow = true;
  midMesh.position.y = -0.03;
  group.add(midMesh);
  const far = makeGround([-620, -460, 340, 460], 10, MID);
  const farMesh = new THREE.Mesh(far.geo, groundMat);
  farMesh.name = "ground-far";
  farMesh.receiveShadow = false;
  farMesh.position.y = -0.04;
  group.add(farMesh);

  /* ── Sea wall: dry stone with a flat cap, either side of the terrace ─── */
  // The south run stops at the jetty: between the dock and the terrace there
  // is no wall, just the gravel path down the ledge.
  const runs: Array<[number, number]> = [[14, 40], [-40, DOCK_GAP[0]]];
  const wallGeos = runs.map(([z0, z1]) => new THREE.BoxGeometry(1.2, 2.4, z1 - z0).translate(-13.6, -0.4, (z0 + z1) / 2));
  const seawallGeo = worldPlanarUVs(mergeGeometries(wallGeos, false)!, STONE_TILE_M);
  const seawall = new THREE.Mesh(seawallGeo, mats.stone);
  seawall.castShadow = true;
  seawall.receiveShadow = true;
  seawall.name = "seawall";
  group.add(seawall);
  const capGeo = mergeGeometries(
    runs.map(([z0, z1]) => new THREE.BoxGeometry(1.4, 0.1, z1 - z0).translate(-13.6, 0.85, (z0 + z1) / 2)),
    false,
  )!;
  const cap = new THREE.Mesh(capGeo, mats.slab);
  cap.castShadow = true;
  cap.receiveShadow = true;
  group.add(cap);

  /* ── Instanced flora and rock ───────────────────────────────────── */
  const rnd = mulberry32(seed);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const col = new THREE.Color();
  const colB = new THREE.Color();

  const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, name: string, shadow: boolean): Instanced => {
    const mesh = new THREE.InstancedMesh(geo, mat, cap);
    mesh.name = name;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return { mesh, mix: new Float32Array(cap), bright: new Float32Array(cap), placed: 0 };
  };
  const place = (inst: Instanced, x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz: number, tiltX = 0, tiltZ = 0) => {
    e.set(tiltX, yaw, tiltZ);
    q.setFromEuler(e);
    s.set(sx, sy, sz);
    p.set(x, y, z);
    m.compose(p, q, s);
    inst.mesh.setMatrixAt(inst.placed, m);
    inst.mix[inst.placed] = rnd();
    inst.bright[inst.placed] = 0.82 + rnd() * 0.36;
    inst.placed++;
  };
  const finish = (inst: Instanced, a: string, b: string, density = 1) => {
    for (let i = 0; i < inst.placed; i++) {
      col.set(a).lerp(colB.set(b), inst.mix[i]!).multiplyScalar(inst.bright[i]!);
      inst.mesh.setColorAt(i, col);
    }
    inst.mesh.instanceMatrix.needsUpdate = true;
    if (inst.mesh.instanceColor) inst.mesh.instanceColor.needsUpdate = true;
    inst.mesh.count = Math.floor(inst.placed * THREE.MathUtils.clamp(density, 0, 1));
    if (!inst.mesh.parent) group.add(inst.mesh);
  };
  const flat = (extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, metalness: 0, flatShading: true, ...extra });
  const soft = (extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, metalness: 0, ...extra });

  const usable = (x: number, z: number, y: number) =>
    terraceMask(x, z) < 0.35 && !onTerrace(x, z) && pathMask(x, z) > 0.55 && y > look.water.level + 0.6 && x > -200;

  // Boulders: the rocky shore, the headland and the steep slopes.
  const ROCK_CAP = 600;
  const rocks = instanced(makeBoulder(seed + 1), flat(), ROCK_CAP, "boulders", true);
  for (let tries = 0; tries < 20000 && rocks.placed < ROCK_CAP; tries++) {
    const shore = rnd() < 0.25;
    const x = shore ? -32 + rnd() * 18 : -120 + rnd() * 250;
    const z = shore ? (rnd() < 0.5 ? 1 : -1) * (7 + rnd() * 40) : -140 + rnd() * 280;
    const y = groundHeight(x, z);
    if (y < look.water.level - 0.4 || terraceMask(x, z) > 0.2 || onTerrace(x, z) || pathMask(x, z) < 0.6) continue;
    // Nothing pokes up through the jetty's deck.
    if (x < DOCK.x0 + 1 && x > DOCK.x1 - 1 && Math.abs(z - DOCK.z) < DOCK.width / 2 + 0.8) continue;
    const slope = slopeAt(x, z);
    if (!shore && slope < 0.45 && rnd() > 0.06) continue;
    const size = shore ? 0.4 + rnd() * rnd() * 1.4 : 0.5 + rnd() * rnd() * 2.6;
    place(rocks, x, y - size * 0.15, z, rnd() * Math.PI * 2, size, size * (0.7 + rnd() * 0.5), size, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4);
  }
  finish(rocks, look.terrain.rock, look.terrain.rockDark);

  // Scrub: rounded bushes clumped by a mid-frequency noise.
  const SCRUB_CAP = 2800;
  const scrub = instanced(makeScrub(seed + 2), soft(), SCRUB_CAP, "scrub", true);
  for (let tries = 0; tries < SCRUB_CAP * 8 && scrub.placed < SCRUB_CAP; tries++) {
    const x = -70 + rnd() * 180;
    const z = -110 + rnd() * 220;
    const y = groundHeight(x, z);
    if (!usable(x, z, y)) continue;
    if (fbm(x * 0.12, z * 0.12) < 0.42 || slopeAt(x, z) > 0.9) continue;
    const w = 0.5 + rnd() * 1.4;
    place(scrub, x, y - 0.06, z, rnd() * Math.PI * 2, w, 0.55 + rnd() * 0.6, w * (0.8 + rnd() * 0.4));
  }
  finish(scrub, look.terrain.scrub, look.terrain.scrubDry, grassDensity);
  // Bushes on drier ground lean dry; the recolour below uses mix, so bias it by noise here.
  for (let i = 0; i < scrub.placed; i++) {
    scrub.mesh.getMatrixAt(i, m);
    const x = m.elements[12]!, z = m.elements[14]!;
    scrub.mix[i] = THREE.MathUtils.clamp(fbm(x * 0.05 + 9, z * 0.05 + 4) * 1.6 - 0.3 + (rnd() - 0.5) * 0.3, 0, 1);
  }
  finish(scrub, look.terrain.scrub, look.terrain.scrubDry, grassDensity);

  // Dry grass: tapered blades in ochre, sparser than a lawn, swaying.
  const GRASS_CAP = 6000;
  const bladeGeo = new THREE.PlaneGeometry(0.05, look.terrain.grassHeight, 1, 2);
  bladeGeo.translate(0, look.terrain.grassHeight / 2, 0);
  {
    const bp = bladeGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) {
      const t = bp.getY(i) / look.terrain.grassHeight;
      bp.setX(i, bp.getX(i) * (1 - t * 0.9));
      bp.setZ(i, t * t * 0.05);
    }
    bladeGeo.computeVertexNormals();
  }
  const bladeMat = new THREE.MeshStandardMaterial({ color: "#ffffff", side: THREE.DoubleSide, roughness: 1 });
  const sway = { value: 0 };
  bladeMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sway;
    shader.uniforms.uSway = { value: look.terrain.sway };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uSway;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          float phase = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.6;
          float bend = uv.y * uv.y;
          transformed.x += sin(uTime * 1.7 + phase) * uSway * bend;
          transformed.z += cos(uTime * 1.1 + phase * 1.3) * uSway * 0.5 * bend;
        }`,
      );
    bladeMat.userData.shader = shader;
  };
  const grass = instanced(bladeGeo, bladeMat, GRASS_CAP, "grass", false);
  for (let tries = 0; tries < GRASS_CAP * 6 && grass.placed < GRASS_CAP; tries++) {
    const x = -40 + rnd() * 150;
    const z = -100 + rnd() * 200;
    const y = groundHeight(x, z);
    if (!usable(x, z, y)) continue;
    if (fbm(x * 0.3 + 2, z * 0.3 + 7) < 0.5) continue;
    place(grass, x, y - 0.03, z, rnd() * Math.PI, 0.8 + rnd() * 0.6, 0.6 + rnd() * 0.9, 1, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5);
  }
  finish(grass, look.terrain.dryGrass, look.terrain.scrubDry, grassDensity);

  // Olive trees on the hillside, spaced like an old grove.
  const TREE_CAP = 140;
  const olive = makeOlive(seed + 3);
  const trunkMat = soft();
  const canopyMat = soft();
  const trunks = instanced(olive.trunk, trunkMat, TREE_CAP, "olive-trunks", true);
  const canopies = instanced(olive.canopy, canopyMat, TREE_CAP, "olive-canopies", true);
  const treeXZ: Array<[number, number]> = [];
  for (let tries = 0; tries < 6000 && trunks.placed < TREE_CAP; tries++) {
    const x = 14 + rnd() * 120;
    const z = (rnd() < 0.5 ? 1 : -1) * (5 + rnd() * 100);
    const y = groundHeight(x, z);
    if (!usable(x, z, y) || pathMask(x, z) < 0.95 || slopeAt(x, z) > 0.5) continue;
    if (fbm(x * 0.03 + 1, z * 0.03 + 8) < 0.45) continue;
    let ok = true;
    for (const [tx, tz] of treeXZ) if (Math.hypot(tx - x, tz - z) < 7) { ok = false; break; }
    if (!ok) continue;
    treeXZ.push([x, z]);
    const sc = 0.8 + rnd() * 0.55;
    const yaw = rnd() * Math.PI * 2;
    const mixSeed = rnd();
    place(trunks, x, y - 0.05, z, yaw, sc, sc, sc);
    place(canopies, x, y - 0.05, z, yaw, sc, sc, sc);
    canopies.mix[canopies.placed - 1] = mixSeed;
  }
  finish(trunks, look.terrain.bark, look.terrain.bark);
  finish(canopies, look.terrain.olive, look.terrain.oliveLight, look.terrain.treeDensity);

  return {
    group,
    ground,
    grass: grass.mesh,
    setGrassDensity(dd) {
      const k = THREE.MathUtils.clamp(dd, 0, 1);
      grass.mesh.count = Math.floor(grass.placed * k);
      scrub.mesh.count = Math.floor(scrub.placed * Math.max(0.35, k));
    },
    update(dt) {
      sway.value += dt;
    },
    applyLook() {
      near.paint();
      mid.paint();
      far.paint();
      finish(rocks, look.terrain.rock, look.terrain.rockDark);
      finish(scrub, look.terrain.scrub, look.terrain.scrubDry, scrub.mesh.count / Math.max(1, scrub.placed));
      finish(grass, look.terrain.dryGrass, look.terrain.scrubDry, grass.mesh.count / Math.max(1, grass.placed));
      finish(trunks, look.terrain.bark, look.terrain.bark);
      finish(canopies, look.terrain.olive, look.terrain.oliveLight, look.terrain.treeDensity);
      const sh = bladeMat.userData.shader as { uniforms: { uSway: { value: number } } } | undefined;
      if (sh) sh.uniforms.uSway.value = look.terrain.sway;
    },
  };
}
