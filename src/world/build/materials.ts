import * as THREE from "three";
import { look } from "../look";
import { makeGravelTexture, makeStoneTextures } from "./textures";

export type MaterialKey =
  | "plaster"
  | "slab"
  | "stone"
  | "concrete"
  | "charcoal"
  | "glass"
  | "oak"
  | "timber"
  | "reed"
  | "aegean"
  | "bloom"
  | "frame"
  | "mat"
  | "floor"
  | "ceiling"
  | "flag"
  | "gravel"
  | "dock"
  | "sail";

/** One shared material per key so merged meshes stay to a few draw calls. */
/** Indoor surfaces glow a little with their own colour so rooms read without a lightmap. */
function selfLit(mat: THREE.MeshStandardMaterial, base: string, amount: number) {
  mat.emissive.set(base).multiplyScalar(amount);
}

export function makeMaterials(): Record<MaterialKey, THREE.Material> {
  const m = look.materials;
  const a = look.interior.ambient;
  const std = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: m.roughness, metalness: 0, ...extra });
  const plaster = std(m.plaster);
  selfLit(plaster, m.plaster, a);
  // The white roof slabs read chalky and matte outdoors; a touch of self-light keeps the fascias bright in shadow.
  const slab = std(m.slab, { roughness: 0.92 });
  selfLit(slab, m.slab, 0.08);
  const stoneTex = makeStoneTextures();
  const stone = std("#ffffff", {
    roughness: 0.96,
    map: stoneTex?.map ?? null,
    bumpMap: stoneTex?.bump ?? null,
    bumpScale: 0.5,
  });
  if (!stoneTex) stone.color.set(m.stone);
  selfLit(stone, m.stone, 0.1);
  const concrete = std(m.concrete, { roughness: 0.95 });
  selfLit(concrete, m.concrete, a * 0.5);
  const charcoal = std(m.charcoal, { roughness: 0.9 });
  selfLit(charcoal, "#3a3836", a);
  const floor = std("#ffffff", { vertexColors: true, roughness: 0.9 });
  selfLit(floor, "#c9c1b4", a * 0.8);
  const ceiling = std("#f3efe8", { roughness: 1 });
  selfLit(ceiling, "#f3efe8", a * 0.7);
  const oak = std(m.oak, { roughness: 0.7 });
  selfLit(oak, m.oak, a * 0.5);
  const timber = std(m.timber, { roughness: 0.8 });
  selfLit(timber, m.timber, a * 0.5);
  const reed = std(m.reed, { roughness: 1 });
  selfLit(reed, m.reed, a * 0.7);
  const aegean = std(m.aegean, { roughness: 0.55 });
  // Bougainvillea is vertex-coloured (bracts and leaves share one mesh).
  const bloom = std("#ffffff", { vertexColors: true, roughness: 0.9 });
  const mat = std(m.mat, { roughness: 0.95 });
  selfLit(mat, m.mat, a * 0.6);
  const frame = std(m.frame, { roughness: 0.6 });
  selfLit(frame, "#5a5856", a * 0.5);
  // Flagstone paving is vertex-coloured (each flag its own shade), like the floors.
  const flag = std("#ffffff", { vertexColors: true, roughness: 0.95 });
  selfLit(flag, "#aaa59c", a * 0.4);
  const gravelTex = makeGravelTexture();
  if (gravelTex) gravelTex.repeat.set(1, 1);
  const gravel = std(look.terrain.gravel, { roughness: 1, map: gravelTex ?? null });
  const dock = std(m.dock, { roughness: 0.9 });
  const sail = std(m.sail, { roughness: 0.95 });
  return {
    plaster,
    slab,
    stone,
    concrete,
    charcoal,
    glass: new THREE.MeshPhysicalMaterial({
      color: m.glassTint,
      transparent: true,
      opacity: m.glassOpacity,
      roughness: 0.05,
      metalness: 0,
      transmission: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    oak,
    timber,
    reed,
    aegean,
    bloom,
    frame,
    mat,
    floor,
    ceiling,
    flag,
    gravel,
    dock,
    sail,
  };
}

export function applyLookToMaterials(mats: Record<MaterialKey, THREE.Material>) {
  const m = look.materials;
  const set = (key: MaterialKey, color: string) => {
    const mat = mats[key] as THREE.MeshStandardMaterial;
    mat.color.set(color);
    mat.roughness = key === "glass" ? mat.roughness : m.roughness;
  };
  set("plaster", m.plaster);
  set("slab", m.slab);
  set("concrete", m.concrete);
  set("charcoal", m.charcoal);
  set("oak", m.oak);
  set("timber", m.timber);
  set("reed", m.reed);
  set("aegean", m.aegean);
  set("frame", m.frame);
  set("mat", m.mat);
  set("dock", m.dock);
  set("sail", m.sail);
  (mats.slab as THREE.MeshStandardMaterial).roughness = 0.92;
  (mats.dock as THREE.MeshStandardMaterial).roughness = 0.9;
  (mats.sail as THREE.MeshStandardMaterial).roughness = 0.95;
  (mats.timber as THREE.MeshStandardMaterial).roughness = 0.8;
  (mats.reed as THREE.MeshStandardMaterial).roughness = 1;
  (mats.aegean as THREE.MeshStandardMaterial).roughness = 0.55;
  (mats.gravel as THREE.MeshStandardMaterial).color.set(look.terrain.gravel);
  // The stone tile is redrawn so its tones follow the look panel.
  const stone = mats.stone as THREE.MeshStandardMaterial;
  const fresh = makeStoneTextures();
  if (fresh) {
    stone.map?.dispose();
    stone.bumpMap?.dispose();
    stone.map = fresh.map;
    stone.bumpMap = fresh.bump;
    stone.needsUpdate = true;
  } else stone.color.set(m.stone);
  stone.roughness = 0.96;
  selfLit(stone, m.stone, 0.1);
  const a = look.interior.ambient;
  selfLit(mats.plaster as THREE.MeshStandardMaterial, m.plaster, a);
  selfLit(mats.slab as THREE.MeshStandardMaterial, m.slab, 0.08);
  selfLit(mats.concrete as THREE.MeshStandardMaterial, m.concrete, a * 0.5);
  selfLit(mats.charcoal as THREE.MeshStandardMaterial, "#3a3836", a);
  selfLit(mats.floor as THREE.MeshStandardMaterial, "#c9c1b4", a * 0.8);
  selfLit(mats.ceiling as THREE.MeshStandardMaterial, "#f3efe8", a * 0.7);
  selfLit(mats.flag as THREE.MeshStandardMaterial, "#aaa59c", a * 0.4);
  selfLit(mats.oak as THREE.MeshStandardMaterial, m.oak, a * 0.5);
  selfLit(mats.timber as THREE.MeshStandardMaterial, m.timber, a * 0.5);
  selfLit(mats.reed as THREE.MeshStandardMaterial, m.reed, a * 0.7);
  selfLit(mats.mat as THREE.MeshStandardMaterial, m.mat, a * 0.6);
  selfLit(mats.frame as THREE.MeshStandardMaterial, "#5a5856", a * 0.5);
  const g = mats.glass as THREE.MeshPhysicalMaterial;
  g.color.set(m.glassTint);
  g.opacity = m.glassOpacity;
}
