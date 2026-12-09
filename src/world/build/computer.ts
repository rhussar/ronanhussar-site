import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Work } from "@/content/types";
import type { MaterialKey } from "./materials";
import { look } from "../look";
import { STONE_TILE_M } from "./textures";
import { worldPlanarUVs } from "./uv";

/**
 * The workshop desk: a stone table in the south-west corner, a slab on
 * two dry-stone piers like the courtyard's, with a curved ultrawide
 * display on an aluminium stand, a keyboard, a mouse, a cup and a notebook, and a stone
 * block for a seat. Local +Z is the front (where the chair is); the
 * layout's yaw turns it to face into the room.
 *
 * The display shows a small desktop with the workshop's apps on it, drawn
 * once onto a canvas. Tapping anything on the desk opens the same desktop
 * as an overlay (the `opens: "computer"` param in layout.ts).
 */

export const DESK = { width: 2.6, depth: 1.0, height: 0.76 };
/**
 * Display size in metres: an ultrawide panel, 2.4:1, `width` measured along
 * the arc, bent round a circle of `radius` whose centre is out in front.
 */
export const SCREEN = { width: 1.3, height: 0.54, radius: 1.2 };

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
/**
 * Bend a geometry built flat in the XY plane round a vertical circle of
 * radius `r` centred at (0, 0, r): x becomes arc length, z depth off the
 * panel's face. Both ends come forward to the viewer.
 */
function bend<T extends THREE.BufferGeometry>(g: T, r: number): T {
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i) / r, rr = r - pos.getZ(i);
    pos.setXYZ(i, rr * Math.sin(a), pos.getY(i), r - rr * Math.cos(a));
  }
  g.computeVertexNormals();
  return g;
}
function merged(geos: THREE.BufferGeometry[], mat: THREE.Material): THREE.Mesh {
  const g = geos.length === 1 ? geos[0]! : mergeGeometries(geos, false)!;
  if (geos.length > 1) for (const x of geos) x.dispose();
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** The desktop wallpaper and icons, as a texture for the display. */
export function drawDesktop(apps: Pick<Work, "title">[]): THREE.CanvasTexture {
  const W = 768, H = 320;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  // Wallpaper: the bay at golden hour, in the site's own colours.
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#35598f");
  g.addColorStop(0.55, "#2d8ca6");
  g.addColorStop(1, "#0f3d63");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const sun = ctx.createRadialGradient(W * 0.72, H * 0.42, 0, W * 0.72, H * 0.42, 150);
  sun.addColorStop(0, "rgba(255,217,171,0.55)");
  sun.addColorStop(1, "rgba(255,217,171,0)");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);
  // Menu bar.
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(0, 0, W, 22);
  ctx.fillStyle = "#fff";
  ctx.font = "600 12px system-ui, -apple-system, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText("Ronan's Mac", 12, 11);
  // Icons in a row, labelled.
  const n = Math.max(1, apps.length);
  const gap = Math.min(150, (W - 60) / n);
  const x0 = W / 2 - ((n - 1) * gap) / 2;
  const colours = ["#ffc48a", "#f0e9d8", "#9ad1c9"];
  apps.forEach((a, i) => {
    const x = x0 + i * gap, y = H * 0.48;
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    roundRect(ctx, x - 30, y - 26, 60, 60, 14);
    ctx.fill();
    ctx.fillStyle = colours[i % colours.length]!;
    roundRect(ctx, x - 30, y - 30, 60, 60, 14);
    ctx.fill();
    ctx.fillStyle = "#1f1e1c";
    ctx.font = "700 30px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(a.title.charAt(0), x, y + 1);
    ctx.fillStyle = "#fff";
    ctx.font = "500 13px system-ui, -apple-system, sans-serif";
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 4;
    ctx.fillText(a.title, x, y + 48);
    ctx.shadowBlur = 0;
    ctx.textAlign = "left";
  });
  // Dock.
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  roundRect(ctx, W / 2 - 90, H - 40, 180, 30, 10);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = ["#f7f4ee", "#9a4f1f", "#3f6b5a", "#4a5d8a", "#d9a441"][i]!;
    roundRect(ctx, W / 2 - 78 + i * 34, H - 36, 22, 22, 6);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function makeComputer(mats: Record<MaterialKey, THREE.Material>, apps: Pick<Work, "title">[]): THREE.Group {
  const grp = new THREE.Group();
  const alu = new THREE.MeshStandardMaterial({ color: "#c9cbcf", metalness: 0.85, roughness: 0.3 });
  const black = new THREE.MeshStandardMaterial({ color: "#151516", roughness: 0.5 });
  const white = new THREE.MeshStandardMaterial({ color: "#f2efe9", roughness: 0.5 });
  const ceramic = new THREE.MeshStandardMaterial({ color: "#e8e2d6", roughness: 0.4 });
  const ink = new THREE.MeshStandardMaterial({ color: "#2b2a2a", roughness: 0.9 });
  const { width: dw, depth: dd, height: dh } = DESK;

  // The table: a thick stone slab, its top proud of two dry-stone piers,
  // with a thinner slab between them as a shelf.
  const slabT = 0.14;
  const stone: THREE.BufferGeometry[] = [box(dw, slabT, dd, 0, dh - slabT / 2, 0)];
  for (const sx of [-1, 1]) stone.push(box(0.6, dh - slabT, dd - 0.24, sx * (dw / 2 - 0.5), (dh - slabT) / 2, 0));
  stone.push(box(dw - 2.2, 0.06, dd - 0.4, 0, 0.2, -0.06));
  grp.add(merged(stone.map((g) => worldPlanarUVs(g, STONE_TILE_M)), mats.stone));

  // The display: a curved panel on a neck and a round foot, set back on
  // the desk, its two ends wrapping forward round the chair.
  const { width: sw, height: sh, radius: sr } = SCREEN;
  const sz = -0.22; // panel centre, local Z
  const sy = dh + 0.18 + sh / 2;
  const curved = (w: number, h: number, d: number, z: number) => bend(new THREE.BoxGeometry(w, h, d, 32, 1, 1), sr).translate(0, sy, sz + z);
  const stand: THREE.BufferGeometry[] = [cyl(0.15, 0.16, 0.014, 0, dh + 0.007, sz - 0.02, 28), box(0.07, 0.2, 0.025, 0, dh + 0.11, sz - 0.03)];
  grp.add(merged([...stand, curved(sw + 0.04, sh + 0.04, 0.014, -0.007)], alu));
  grp.add(merged([curved(sw + 0.03, sh + 0.03, 0.008, 0.004)], black));
  const tex = drawDesktop(apps);
  const screenMat = new THREE.MeshStandardMaterial({ map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.55 + look.interior.ambient, roughness: 0.25 });
  const screen = new THREE.Mesh(bend(new THREE.PlaneGeometry(sw, sh, 32, 1).translate(0, 0, 0.0085), sr), screenMat);
  screen.position.set(0, sy, sz);
  screen.name = "screen";
  grp.add(screen);

  // Keyboard and mouse.
  grp.add(merged([box(0.42, 0.01, 0.13, -0.06, dh + 0.005, 0.14)], alu));
  grp.add(merged([box(0.40, 0.004, 0.11, -0.06, dh + 0.012, 0.14)], ink));
  const mouse = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), white);
  mouse.scale.set(0.031, 0.016, 0.055);
  mouse.position.set(0.28, dh + 0.012, 0.15);
  mouse.castShadow = true;
  grp.add(mouse);

  // A cup and a closed notebook.
  const cup: THREE.BufferGeometry[] = [cyl(0.04, 0.035, 0.09, 0.85, dh + 0.045, 0.05, 20)];
  const handle = new THREE.TorusGeometry(0.025, 0.006, 8, 16);
  handle.rotateY(Math.PI / 2);
  handle.translate(0.895, dh + 0.048, 0.05);
  cup.push(handle);
  grp.add(merged(cup, ceramic));
  grp.add(merged([box(0.15, 0.015, 0.21, -0.85, dh + 0.0075, 0.1)], mats.frame));

  // The seat: a cut stone block, pulled in at the front, with a white slab
  // cap like the low walls outside. A cube of the same stone as the desk.
  const seat: THREE.BufferGeometry[] = [box(0.46, 0.42, 0.46, 0.05, 0.21, 0.66), box(0.36, 0.04, 0.36, 0.05, 0.02, 0.66)];
  grp.add(merged(seat.map((g) => worldPlanarUVs(g, STONE_TILE_M)), mats.stone));
  grp.add(merged([box(0.5, 0.05, 0.5, 0.05, 0.445, 0.66)], mats.slab));

  grp.userData.dispose = () => {
    tex.dispose();
    for (const m of [alu, black, white, ceramic, ink, screenMat]) m.dispose();
  };
  return grp;
}
