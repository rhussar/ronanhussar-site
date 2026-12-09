import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { MaterialKey } from "./materials";
import { CHANNEL_TABLE, type Prop } from "../layout";

/**
 * The portico's channel table: a long oak table from wall to wall, and on
 * it a ceramic tile for each channel, leaning back on a small oak foot,
 * with the channel's mark drawn onto its face. Local +Z is the front (the
 * room side); the layout's yaw turns it.
 *
 * Every mesh of a tile carries `userData.target = "channel:<id>"`, so a tap
 * on it opens that channel's label. `channelTiles` gives the engine where
 * each tile stands, for the glide.
 */

const T = CHANNEL_TABLE;
/** How far back from the table a visitor stands after tapping a tile (metres). */
const STAND_BACK = 2.4;
/** How far each tile leans back from vertical. */
const LEAN = THREE.MathUtils.degToRad(12);
const TILE_D = 0.045;
const PX = 256;

const _m = new THREE.Matrix4();
function box(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(_m.makeTranslation(x, y, z));
  return g;
}

function channelIds(p: Prop): string[] {
  return String(p.params?.channels ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}

export interface ChannelTile {
  id: string;
  /** Centre of the tile's face, world space. */
  at: [number, number, number];
  /** Where to stand to read it, world XZ. */
  standAt: [number, number];
}

/** Tile centres along the table, local X, evenly spaced. */
function localX(i: number, n: number) {
  return -T.length / 2 + ((i + 0.5) * T.length) / n;
}

export function channelTiles(p: Prop): ChannelTile[] {
  const ids = channelIds(p);
  const yaw = THREE.MathUtils.degToRad(p.yaw ?? 0);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const y = T.height + 0.02 + (T.tile / 2) * Math.cos(LEAN);
  return ids.map((id, i) => {
    const lx = localX(i, ids.length), lz = -0.04;
    const x = p.at[0] + lx * c + lz * s, z = p.at[2] - lx * s + lz * c;
    return { id, at: [x, p.at[1] + y, z], standAt: [x + s * STAND_BACK, z + c * STAND_BACK] };
  });
}

/** Round-cornered square path on a 2D context. */
function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Each mark fills a PX×PX cell on a ceramic ground. */
function drawMark(g: CanvasRenderingContext2D, id: string, ox: number) {
  const S = PX, pad = 22, w = S - pad * 2, r = 44;
  g.save();
  g.translate(ox, 0);
  g.fillStyle = "#efe9df";
  g.fillRect(0, 0, S, S);
  rounded(g, pad, pad, w, w, r);
  g.save();
  g.clip();
  switch (id) {
    case "youtube": {
      g.fillStyle = "#ff0033";
      g.fillRect(pad, pad, w, w);
      g.fillStyle = "#fff";
      g.beginPath();
      g.moveTo(S * 0.4, S * 0.33);
      g.lineTo(S * 0.4, S * 0.67);
      g.lineTo(S * 0.69, S * 0.5);
      g.closePath();
      g.fill();
      break;
    }
    case "instagram": {
      const grad = g.createRadialGradient(pad + w * 0.3, pad + w * 1.05, 0, pad + w * 0.3, pad + w * 1.05, w * 1.3);
      grad.addColorStop(0, "#fdd775");
      grad.addColorStop(0.25, "#fa7e1e");
      grad.addColorStop(0.5, "#d62976");
      grad.addColorStop(0.75, "#962fbf");
      grad.addColorStop(1, "#4f5bd5");
      g.fillStyle = grad;
      g.fillRect(pad, pad, w, w);
      g.strokeStyle = "#fff";
      g.lineWidth = 15;
      rounded(g, S * 0.27, S * 0.27, S * 0.46, S * 0.46, 34);
      g.stroke();
      g.beginPath();
      g.arc(S / 2, S / 2, S * 0.11, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(S * 0.635, S * 0.365, 9, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case "linkedin": {
      g.fillStyle = "#0a66c2";
      g.fillRect(pad, pad, w, w);
      g.fillStyle = "#fff";
      g.fillRect(S * 0.27, S * 0.43, S * 0.1, S * 0.32);
      g.beginPath();
      g.arc(S * 0.32, S * 0.32, S * 0.058, 0, Math.PI * 2);
      g.fill();
      // "n": a stem and a rounded shoulder.
      g.fillRect(S * 0.45, S * 0.43, S * 0.1, S * 0.32);
      g.fillRect(S * 0.63, S * 0.54, S * 0.1, S * 0.21);
      g.lineWidth = S * 0.1;
      g.strokeStyle = "#fff";
      g.beginPath();
      g.arc(S * 0.59, S * 0.55, S * 0.09, Math.PI, 0);
      g.stroke();
      break;
    }
    case "x": {
      g.fillStyle = "#000";
      g.fillRect(pad, pad, w, w);
      g.strokeStyle = "#fff";
      g.lineCap = "butt";
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(S * 0.7, S * 0.28);
      g.lineTo(S * 0.3, S * 0.72);
      g.stroke();
      // The thick stroke is an outlined parallelogram, the X's hollow leg.
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(S * 0.28, S * 0.28);
      g.lineTo(S * 0.4, S * 0.28);
      g.lineTo(S * 0.72, S * 0.72);
      g.lineTo(S * 0.6, S * 0.72);
      g.closePath();
      g.stroke();
      break;
    }
    case "calendar": {
      g.fillStyle = "#ffffff";
      g.fillRect(pad, pad, w, w);
      g.fillStyle = "#1a73e8";
      g.fillRect(pad, pad, w, w * 0.26);
      g.fillStyle = "#fff";
      g.font = `600 ${Math.round(S * 0.1)}px sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("BOOK", S / 2, pad + w * 0.13);
      g.fillStyle = "#1a73e8";
      g.font = `700 ${Math.round(S * 0.36)}px sans-serif`;
      g.fillText("31", S / 2, pad + w * 0.62);
      break;
    }
    case "substack": {
      g.fillStyle = "#ff6719";
      g.fillRect(pad, pad, w, w);
      g.fillStyle = "#fff";
      g.fillRect(S * 0.28, S * 0.27, S * 0.44, S * 0.06);
      g.fillRect(S * 0.28, S * 0.38, S * 0.44, S * 0.06);
      // The open envelope: a bar whose bottom edge folds up to a point.
      g.beginPath();
      g.moveTo(S * 0.28, S * 0.49);
      g.lineTo(S * 0.72, S * 0.49);
      g.lineTo(S * 0.72, S * 0.74);
      g.lineTo(S * 0.5, S * 0.63);
      g.lineTo(S * 0.28, S * 0.74);
      g.closePath();
      g.fill();
      break;
    }
    case "github": {
      g.fillStyle = "#24292f";
      g.fillRect(pad, pad, w, w);
      g.fillStyle = "#fff";
      // The mark, simplified: a round head with two ears and a body below.
      g.beginPath();
      g.arc(S / 2, S * 0.47, S * 0.2, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(S * 0.33, S * 0.36); g.lineTo(S * 0.32, S * 0.22); g.lineTo(S * 0.45, S * 0.3); g.closePath();
      g.moveTo(S * 0.67, S * 0.36); g.lineTo(S * 0.68, S * 0.22); g.lineTo(S * 0.55, S * 0.3); g.closePath();
      g.fill();
      g.fillRect(S * 0.42, S * 0.6, S * 0.16, S * 0.16);
      g.fillStyle = "#24292f";
      g.beginPath();
      g.arc(S * 0.43, S * 0.46, S * 0.035, 0, Math.PI * 2);
      g.arc(S * 0.57, S * 0.46, S * 0.035, 0, Math.PI * 2);
      g.fill();
      break;
    }
    default: {
      g.fillStyle = "#6b645a";
      g.fillRect(pad, pad, w, w);
    }
  }
  g.restore();
  g.restore();
}

export function makeChannelTable(p: Prop, mats: Record<MaterialKey, THREE.Material>): THREE.Group {
  const group = new THREE.Group();
  const ids = channelIds(p);

  // The table: an oak top on square legs, a leg pair at each end and every two metres between.
  const top = 0.05, leg = 0.06;
  const oak: THREE.BufferGeometry[] = [box(T.length, top, T.depth, 0, T.height - top / 2, 0)];
  const pairs = Math.max(2, Math.ceil(T.length / 2) + 1);
  for (let i = 0; i < pairs; i++) {
    const x = -T.length / 2 + leg + 0.05 + (i * (T.length - 2 * (leg + 0.05))) / (pairs - 1);
    for (const z of [-1, 1]) oak.push(box(leg, T.height - top, leg, x, (T.height - top) / 2, z * (T.depth / 2 - leg / 2 - 0.04)));
  }
  oak.push(box(T.length - 0.2, 0.08, 0.03, 0, T.height - top - 0.04, T.depth / 2 - 0.05));
  const table = new THREE.Mesh(mergeGeometries(oak, false)!, mats.oak);
  for (const g of oak) g.dispose();
  group.add(table);

  // The marks, one canvas cell each.
  const canvas = document.createElement("canvas");
  canvas.width = PX * Math.max(1, ids.length);
  canvas.height = PX;
  const ctx = canvas.getContext("2d");
  if (ctx) ids.forEach((id, i) => drawMark(ctx, id, i * PX));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 });
  const ceramic = new THREE.MeshStandardMaterial({ color: "#efe9df", roughness: 0.4 });

  const s = T.tile;
  ids.forEach((id, i) => {
    const tile = new THREE.Group();
    tile.position.set(localX(i, ids.length), T.height + 0.02, -0.04);
    // The foot: a low oak block the tile rests against.
    const foot = new THREE.Mesh(box(s * 0.9, 0.02, 0.14, 0, -0.01, 0), mats.oak);
    tile.add(foot);
    const lean = new THREE.Group();
    lean.rotation.x = -LEAN;
    const body = new THREE.Mesh(new RoundedBoxGeometry(s, s, TILE_D, 3, 0.03), ceramic);
    body.position.set(0, s / 2, 0);
    lean.add(body);
    const plane = new THREE.PlaneGeometry(s * 0.96, s * 0.96);
    const uv = plane.attributes.uv!;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / ids.length);
    const mark = new THREE.Mesh(plane, face);
    mark.position.set(0, s / 2, TILE_D / 2 + 0.001);
    lean.add(mark);
    tile.add(lean);
    tile.traverse((o) => void (o.userData.target = `channel:${id}`));
    group.add(tile);
  });
  return group;
}
