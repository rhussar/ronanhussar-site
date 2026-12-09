import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import type { AboutBook, Channel, FeedItem, PhotoManifest, PhotoManifestEntry, RoomId, Work } from "@/content/types";
import { slots, type Slot } from "../layout";
import { buildAtlas, type Atlas, type PlaqueSpec } from "../build/text";
import { buildTv } from "./tv";
import { buildBanner } from "./banner";
import { buildLectern } from "./lectern";
import type { MaterialKey } from "../build/materials";
import type { Tier } from "@/lib/tier";
import { TIERS } from "@/lib/tier";

/**
 * Hangs the art: frames, mats and pictures on every slot, a plaque beside
 * each, and the plaque atlases (one per room). Everything static that shares
 * a material (frames, mats, empty screens, all of a room's plaques) is merged
 * into one mesh; picking uses invisible planes, one per piece, so draw calls
 * stay low regardless of how much is on the walls.
 *
 * Photos load as KTX2 when a manifest entry exists; otherwise the picture
 * shows the work's dominant colour, or a soft grey in the greybox.
 */

export interface ArtData {
  works: Work[];
  channels: Channel[];
  about: AboutBook;
  videos: FeedItem[];
  essays: FeedItem[];
  photos: PhotoManifest;
  profile: { name: string; tagline: string; intro: string[]; surprising?: string };
}

export interface Pickable {
  object: THREE.Object3D;
  /** Work id, or "video:<id>" / "essay:<id>" / "channel:<id>" / "lectern". */
  target: string;
  slot: Slot;
  /** Point the camera should look at (centre of the piece). */
  lookAt: THREE.Vector3;
  /** Where to stand when gliding to it. */
  standAt: [number, number];
}

export interface Art {
  group: THREE.Group;
  pickables: Pickable[];
  atlases: THREE.Texture[];
  /** Photo textures by manifest key, for per-room residency. */
  textures: Map<string, THREE.Texture>;
  /** What a tap at this UV on the screening room's big screen ("tv") lands on. */
  tvTarget(uv: THREE.Vector2): string;
  /** Settles when the screen and book images arrive or fail; photos load later. */
  loaded: Promise<void>;
  /** Add photo textures to the existing frames after the arrival is interactive. */
  loadPhotos(loader: KTX2Loader, tier: Tier): Promise<void>;
  dispose(): void;
}

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _m = new THREE.Matrix4();
const _one = new THREE.Vector3(1, 1, 1);
const _n = new THREE.Vector3();

function basis(slot: Slot) {
  _pos.set(slot.at[0], slot.at[1], slot.at[2]);
  _quat.setFromEuler(_euler.set(-THREE.MathUtils.degToRad(slot.tilt ?? 0), THREE.MathUtils.degToRad(slot.yaw), 0, "YXZ"));
  _n.set(0, 0, 1).applyQuaternion(_quat);
  return { pos: _pos, quat: _quat, normal: _n };
}

function standPoint(slot: Slot, distance: number): [number, number] {
  const { pos, normal } = basis(slot);
  return [pos.x + normal.x * distance, pos.z + normal.z * distance];
}

/** Collects static geometry per material and merges it at the end. */
class Merger {
  private buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, material: THREE.Material, pos: THREE.Vector3, quat: THREE.Quaternion, localOffset?: THREE.Vector3) {
    if (localOffset) geo.translate(localOffset.x, localOffset.y, localOffset.z);
    geo.applyMatrix4(_m.compose(pos, quat, _one));
    if (!this.buckets.has(material)) this.buckets.set(material, []);
    this.buckets.get(material)!.push(geo);
  }
  finish(group: THREE.Group, name: string) {
    for (const [material, geos] of this.buckets) {
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, material);
      mesh.name = `${name}:${material.name || material.uuid.slice(0, 6)}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.buckets.clear();
  }
}

function uvRegion(g: THREE.PlaneGeometry, atlas: Atlas, id: string) {
  const r = atlas.regions.get(id);
  if (!r) return;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  uv.setXY(0, r.u0, r.v1);
  uv.setXY(1, r.u1, r.v1);
  uv.setXY(2, r.u0, r.v0);
  uv.setXY(3, r.u1, r.v0);
  uv.needsUpdate = true;
}

export function slotPlaqueSpecs(data: ArtData): Map<RoomId, PlaqueSpec[]> {
  const byRoom = new Map<RoomId, PlaqueSpec[]>();
  const add = (room: RoomId, s: PlaqueSpec) => {
    if (!byRoom.has(room)) byRoom.set(room, []);
    byRoom.get(room)!.push(s);
  };
  for (const w of data.works) {
    const slot = slots.find((s) => s.id === w.slot);
    if (!slot) continue;
    if (slot.kind === "app") continue; // lives on the computer, not a wall
    const dark = slot.room === "screening";
    if (w.kind === "text") {
      add(slot.room, {
        id: `work:${w.id}`,
        title: w.title,
        meta: w.medium,
        body: w.label,
        width: slot.size[0],
        height: slot.size[1],
        theme: dark ? "dark" : "light",
        scale: 1.6,
      });
    } else {
      add(slot.room, {
        id: `work:${w.id}`,
        title: w.title,
        meta: [w.date, w.medium].filter(Boolean).join(" · "),
        body: w.label,
        width: w.kind === "project" ? 0.5 : 0.42,
        height: w.kind === "project" ? 0.36 : 0.3,
        theme: dark ? "dark" : "light",
      });
    }
  }
  add("outside", {
    id: "door-signature",
    title: data.profile.surprising ? "One more thing" : "",
    body: data.profile.surprising ?? "",
    width: 0.7,
    height: 0.5,
    scale: 0.9,
  });
  return byRoom;
}

/** How far in front of the big screen a glide stands the visitor: past the coffee table, close enough to tap a tile. */
const TV_STAND = 2.7;

export async function buildArt(
  data: ArtData,
  tier: Tier,
  mats: Record<MaterialKey, THREE.Material>,
  onProgress?: (done: number, total: number) => void,
): Promise<Art> {
  const group = new THREE.Group();
  group.name = "art";
  const pickables: Pickable[] = [];
  const textures = new Map<string, THREE.Texture>();
  const atlases: THREE.Texture[] = [];
  const merger = new Merger();
  const dynamic: THREE.Mesh[] = []; // per-piece meshes with their own material (photos, thumbnails)
  const disposers: Array<() => void> = [];

  const atlasByRoom = new Map<RoomId, Atlas>();
  const atlasMats = new Map<RoomId, THREE.MeshStandardMaterial>();
  for (const [room, specs] of slotPlaqueSpecs(data)) {
    const atlas = buildAtlas(specs);
    atlasByRoom.set(room, atlas);
    atlases.push(atlas.texture);
    const m = new THREE.MeshStandardMaterial({ map: atlas.texture, roughness: 0.9 });
    m.name = `atlas:${room}`;
    atlasMats.set(room, m);
  }

  const grey = new THREE.MeshStandardMaterial({ color: "#9a9590", roughness: 0.9 });
  grey.name = "grey";
  const screenMat = new THREE.MeshStandardMaterial({ color: "#141414", roughness: 0.4 });
  screenMat.name = "screen";
  const pickMat = new THREE.MeshBasicMaterial({ visible: false });
  // A photo's frame shows this until its picture arrives. Starting with a
  // map means the shader compiled at warm-up already samples one, so the
  // picture landing later is a texture swap, not a mid-walk recompile.
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  blank.needsUpdate = true;
  const loads: Promise<void>[] = [];
  const photoTargets: Array<{ key: string; entry: PhotoManifestEntry; hero: boolean; material: THREE.MeshStandardMaterial }> = [];
  let photoLoad: Promise<void> | null = null;
  let disposed = false;
  let done = 0;
  const report = () => onProgress?.(++done, loads.length);

  /** An invisible plane that raycasts for this piece. */
  const pick = (slot: Slot, target: string, w: number, h: number, y?: number, standDist?: number) => {
    const { pos, quat } = basis(slot);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), pickMat);
    mesh.position.copy(pos);
    if (y !== undefined) mesh.position.y = y;
    mesh.quaternion.copy(quat);
    mesh.visible = false;
    mesh.name = `pick:${target}`;
    mesh.userData.target = target;
    group.add(mesh);
    pickables.push({ object: mesh, target, slot, lookAt: mesh.position.clone(), standAt: standPoint(slot, standDist ?? Math.max(1.6, w * 0.9)) });
    return mesh;
  };

  const hangFrame = (slot: Slot, picture: THREE.Material | null, target: string, depth = 0.04) => {
    const { pos, quat } = basis(slot);
    const [w, h] = slot.size;
    merger.add(new THREE.BoxGeometry(w + 0.08, h + 0.08, depth), mats.frame, pos, quat, new THREE.Vector3(0, 0, depth / 2));
    merger.add(new THREE.PlaneGeometry(w + 0.02, h + 0.02), mats.mat, pos, quat, new THREE.Vector3(0, 0, depth + 0.001));
    if (slot.tilt) {
      // A standing frame: a strut from high on its back down to the table.
      const a = THREE.MathUtils.degToRad(slot.tilt), len = (h + 0.08) * 0.7;
      const strut = new THREE.BoxGeometry(0.03, len, 0.012);
      strut.rotateX(2 * a);
      merger.add(strut, mats.frame, pos, quat, new THREE.Vector3(0, -(h + 0.08) / 2 + (len / 2) * Math.cos(2 * a), -(len / 2) * Math.sin(2 * a) - 0.006));
    }
    const picGeo = new THREE.PlaneGeometry(w - 0.1, h - 0.1);
    if (picture && picture !== grey && picture !== screenMat && picture !== mats.mat) {
      // Unique material (a photo or a thumbnail): its own mesh.
      const mesh = new THREE.Mesh(picGeo, picture);
      mesh.position.copy(pos).addScaledVector(_n, depth + 0.002);
      mesh.quaternion.copy(quat);
      mesh.name = `picture:${target}`;
      group.add(mesh);
      dynamic.push(mesh);
    } else {
      merger.add(picGeo, picture ?? grey, pos, quat, new THREE.Vector3(0, 0, depth + 0.002));
    }
    if (!target.startsWith("slot:")) pick(slot, target, w, h);
  };

  const hangPlaque = (slot: Slot, id: string, w = 0.42, h = 0.3) => {
    const atlas = atlasByRoom.get(slot.room);
    if (!atlas || !atlas.regions.has(id)) return;
    const { pos, quat } = basis(slot);
    const g = new THREE.PlaneGeometry(w, h);
    uvRegion(g, atlas, id);
    const dx = slot.size[0] / 2 + 0.12 + w / 2;
    const y = slot.kind === "plinth" ? 1.05 : Math.max(1.35, pos.y - slot.size[1] / 2 + 0.2);
    merger.add(g, atlasMats.get(slot.room)!, pos, quat, new THREE.Vector3(dx, y - pos.y, 0.006));
  };

  /** A plaque-textured panel filling a slot (text walls, essay plates, leaflets). */
  const panel = (slot: Slot, id: string, target: string | null, tilt = 0, standDist?: number) => {
    const atlas = atlasByRoom.get(slot.room);
    if (!atlas) return;
    const { pos, quat } = basis(slot);
    const g = new THREE.PlaneGeometry(slot.size[0], slot.size[1]);
    uvRegion(g, atlas, id);
    if (tilt) g.rotateX(tilt);
    merger.add(g, atlasMats.get(slot.room)!, pos, quat, new THREE.Vector3(0, 0, 0.004));
    if (target) pick(slot, target, slot.size[0], slot.size[1], undefined, standDist);
  };

  const photoMaterial = (key: string | undefined, hero: boolean): THREE.Material => {
    if (!key || !data.photos[key]) return grey;
    const entry = data.photos[key]!;
    // Keep the map shader compiled during warm-up, then swap only its texture.
    const m = new THREE.MeshStandardMaterial({ color: entry.color, roughness: 0.85, map: blank });
    photoTargets.push({ key, entry, hero, material: m });
    return m;
  };

  /* ── Works ────────────────────────────────────────────────────────── */
  for (const w of data.works) {
    const slot = slots.find((s) => s.id === w.slot);
    if (!slot || slot.kind === "app") continue;
    if (w.kind === "text") {
      panel(slot, `work:${w.id}`, w.id, 0, 3.2);
      continue;
    }
    if (slot.kind === "plinth") {
      const { pos, quat } = basis(slot);
      // A slab on the plinth and the plaque on the plinth's front face.
      merger.add(new THREE.BoxGeometry(0.5, 0.03, 0.34), mats.frame, pos, quat, new THREE.Vector3(0, 0.965, 0));
      const atlas = atlasByRoom.get(slot.room)!;
      const g = new THREE.PlaneGeometry(0.5, 0.36);
      uvRegion(g, atlas, `work:${w.id}`);
      merger.add(g, atlasMats.get(slot.room)!, pos, quat, new THREE.Vector3(0, 0.62, slot.size[1] / 2 + 0.006));
      pick(slot, w.id, 1.2, 1.0, 0.7, 1.7);
      pickables[pickables.length - 1]!.lookAt.set(slot.at[0], 0.95, slot.at[2]);
      continue;
    }
    hangFrame(slot, w.kind === "photo" ? photoMaterial(w.photo, !!w.hero) : mats.mat, w.id, w.kind === "plate" ? 0.02 : 0.05);
    if (w.plaque !== false) hangPlaque(slot, `work:${w.id}`, w.kind === "project" ? 0.5 : 0.42, w.kind === "project" ? 0.36 : 0.3);
  }

  /* ── The big screen ─────────────────────────────────────────────── */
  // The big screen: the channel page, unlit like a matte display (a lit
  // material caught the lamps as a glare spot), with one pick plane whose UV
  // says which tile (or the channel itself) was tapped.
  const tv = buildTv(data.channels.find((c) => c.id === "youtube"), data.profile.name, data.videos);
  const tvMat = new THREE.MeshBasicMaterial({ map: tv.texture, toneMapped: false });
  tvMat.name = "tv";
  {
    const slot = slots.find((s) => s.id === "screening-screen")!;
    hangFrame(slot, tvMat, "slot:screening-screen", 0.03);
    pick(slot, "tv", slot.size[0], slot.size[1], undefined, TV_STAND);
    loads.push(tv.load().finally(report));
  }
  /* ── Banners (Leland, Substack): a cloth on a rod, tapping it opens the channel card ── */
  for (const bannerSlot of slots) {
    if (bannerSlot.kind !== "banner") continue;
    const channel = data.channels.find((c) => c.id === bannerSlot.channel);
    if (!channel) continue;
    const [w, h] = bannerSlot.size;
    const { pos, quat } = basis(bannerSlot);
    const tex = buildBanner(channel);
    textures.set(`banner:${channel.id}`, tex);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.95 }));
    cloth.position.copy(pos).addScaledVector(_n, 0.03);
    cloth.quaternion.copy(quat);
    cloth.name = `banner:${channel.id}`;
    group.add(cloth);
    dynamic.push(cloth);
    // The rod across the top, its two finials, and the brackets holding it off the wall.
    const rod = new THREE.CylinderGeometry(0.018, 0.018, w + 0.14, 10).rotateZ(Math.PI / 2);
    merger.add(rod, mats.frame, pos, quat, new THREE.Vector3(0, h / 2 + 0.01, 0.03));
    for (const side of [-1, 1]) {
      merger.add(new THREE.SphereGeometry(0.03, 10, 8), mats.frame, pos, quat, new THREE.Vector3(side * (w / 2 + 0.08), h / 2 + 0.01, 0.03));
      merger.add(new THREE.BoxGeometry(0.03, 0.03, 0.06), mats.frame, pos, quat, new THREE.Vector3(side * (w / 2 - 0.08), h / 2 + 0.01, 0.0));
    }
    pick(bannerSlot, `channel:${channel.id}`, w, h, undefined, 2.2);
  }

  /* ── The book on its stand in the portico: tapping it opens the spread ── */
  const lecternSlot = slots.find((s) => s.kind === "lectern");
  if (lecternSlot) {
    const lectern = buildLectern(data.about, tier === "low" ? 640 : 1024);
    const { pos, quat } = basis(lecternSlot);
    lectern.group.position.copy(pos);
    lectern.group.quaternion.copy(quat);
    group.add(lectern.group);
    disposers.push(() => lectern.dispose());
    loads.push(lectern.load().finally(report));
    // One pick plane over the stand and the book; a glide stands back far
    // enough to see both pages and looks down at them, not at the stone.
    pick(lecternSlot, "lectern", 1.1, 1.25, 0.62, 1.35);
    pickables[pickables.length - 1]!.lookAt.copy(lectern.centre).applyQuaternion(lectern.group.quaternion).add(lectern.group.position);
  }

  /* ── The signature (the channels are tiles on the portico table) ── */
  {
    // The signature on the back of the front door is a discovery: pickable through its propId.
    const slot = slots.find((s) => s.id === "door-signature")!;
    panel(slot, "door-signature", null);
    const { pos, quat } = basis(slot);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(slot.size[0], slot.size[1]), pickMat);
    p.position.copy(pos);
    p.quaternion.copy(quat);
    p.visible = false;
    p.name = "pick:signature";
    p.userData.propId = "door-signature";
    group.add(p);
  }
  // Remaining frame slots get grey mats so the hang reads.
  for (const slot of slots) {
    if (slot.kind !== "frame" || pickables.some((p) => p.slot.id === slot.id)) continue;
    hangFrame(slot, grey, `slot:${slot.id}`, 0.04);
  }

  merger.finish(group, "art");
  return {
    group,
    pickables,
    atlases,
    textures,
    tvTarget: (uv) => tv.targetAt(uv),
    loaded: Promise.all(loads).then(() => undefined),
    loadPhotos(loader, photoTier) {
      if (disposed) return Promise.resolve();
      if (photoLoad) return photoLoad;
      const photoSpec = TIERS[photoTier];
      photoLoad = Promise.all(photoTargets.map(async ({ key, entry, hero, material }) => {
        const size = hero ? photoSpec.heroPhotoSize : photoSpec.photoSize;
        const avail = entry.ktx2.includes(size) ? size : entry.ktx2[entry.ktx2.length - 1];
        if (!avail) return;
        try {
          const texture = await loader.loadAsync(`/photos/${entry.hash}-${avail}.ktx2`);
          if (disposed) {
            texture.dispose();
            return;
          }
          texture.colorSpace = THREE.SRGBColorSpace;
          textures.set(key, texture);
          material.map = texture;
          material.color.set("#ffffff");
          material.needsUpdate = true;
        } catch {
          // Keep the coloured placeholder when a photo cannot be loaded.
        }
      })).then(() => undefined);
      return photoLoad;
    },
    dispose() {
      disposed = true;
      tv.dispose();
      blank.dispose();
      for (const d of disposers) d();
      for (const t of atlases) t.dispose();
      for (const t of textures.values()) t.dispose();
      for (const m of atlasMats.values()) m.dispose();
      grey.dispose();
      screenMat.dispose();
      pickMat.dispose();
      for (const d of dynamic) (d.material as THREE.Material).dispose();
      group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    },
  };
}
