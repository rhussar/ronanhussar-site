import * as THREE from "three";
import { look } from "../look";
import { mulberry32 } from "./flora";

/**
 * Procedural surface textures drawn onto canvases at build time, so the
 * island needs no image assets for its walls. One 512 px tile spans
 * `STONE_TILE_M` metres of wall; the builders write world-space UVs to match.
 */

export const STONE_TILE_M = 2.4;

export interface StoneTextures {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  return ctx ? [c, ctx] : null;
}

function tex(c: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/**
 * Dry-stacked Cycladic stone: courses of irregular flat stones, thin dark
 * joints, each stone its own warm-grey tone with a lighter top edge. The
 * tile wraps in both directions (stones straddling an edge are drawn twice).
 */
export function makeStoneTextures(seed = 5): StoneTextures | null {
  const size = 512;
  const col = canvas(size);
  const bmp = canvas(size);
  if (!col || !bmp) return null;
  const [cc, cx] = col;
  const [bc, bx] = bmp;
  const rnd = mulberry32(seed);
  const m = look.materials;
  const light = new THREE.Color(m.stoneLight);
  const dark = new THREE.Color(m.stoneDark);
  const base = new THREE.Color(m.stone);
  // Field stone is never one colour: some pieces run rust, some chalk-pale.
  const rust = new THREE.Color("#b3946e");
  const pale = new THREE.Color("#d6cfc3");
  const c = new THREE.Color();

  cx.fillStyle = m.mortar;
  cx.fillRect(0, 0, size, size);
  bx.fillStyle = "#202020";
  bx.fillRect(0, 0, size, size);

  // Courses: heights vary a little; the last course is stretched to close the tile.
  const rows: number[] = [];
  let y = 0;
  while (y < size - 40) {
    const h = 58 + Math.floor(rnd() * 34);
    rows.push(h);
    y += h;
  }
  rows[rows.length - 1]! += size - y;

  const drawStone = (x0: number, y0: number, w: number, h: number) => {
    const gap = 3 + rnd() * 2;
    const t = rnd();
    c.copy(base).lerp(t < 0.5 ? dark : light, Math.abs(t - 0.5) * 1.4);
    const kind = rnd();
    if (kind < 0.18) c.lerp(rust, 0.6);
    else if (kind < 0.34) c.lerp(pale, 0.55);
    c.multiplyScalar(0.9 + rnd() * 0.2);
    const r = 5 + rnd() * 6;
    // Slightly rounded corners and a random lean so the courses aren't a grid.
    const lean = (rnd() - 0.5) * 5;
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const x = x0 + dx + gap, yy = y0 + dy + gap, ww = w - gap * 2, hh = h - gap * 2;
        cx.beginPath();
        cx.moveTo(x + r, yy + lean);
        cx.lineTo(x + ww - r, yy);
        cx.quadraticCurveTo(x + ww, yy, x + ww, yy + r);
        cx.lineTo(x + ww, yy + hh - r);
        cx.quadraticCurveTo(x + ww, yy + hh, x + ww - r, yy + hh - lean);
        cx.lineTo(x + r, yy + hh);
        cx.quadraticCurveTo(x, yy + hh, x, yy + hh - r);
        cx.lineTo(x, yy + r);
        cx.quadraticCurveTo(x, yy, x + r, yy + lean);
        cx.closePath();
        cx.fillStyle = `#${c.getHexString()}`;
        cx.fill();
        // Light top edge, dark bottom edge: a cheap bevel.
        cx.fillStyle = "rgba(255,255,255,0.10)";
        cx.fillRect(x + 2, yy + 1, ww - 4, 3);
        cx.fillStyle = "rgba(0,0,0,0.14)";
        cx.fillRect(x + 2, yy + hh - 4, ww - 4, 3);
        // Speckle.
        for (let i = 0; i < 14; i++) {
          cx.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.12)";
          cx.fillRect(x + rnd() * ww, yy + rnd() * hh, 2 + rnd() * 3, 1 + rnd() * 2);
        }
        // Bump: the stone face is high, brightening toward its centre.
        const g = bx.createRadialGradient(x + ww / 2, yy + hh / 2, 2, x + ww / 2, yy + hh / 2, Math.max(ww, hh) * 0.7);
        g.addColorStop(0, "#d8d8d8");
        g.addColorStop(1, "#7a7a7a");
        bx.fillStyle = g;
        bx.beginPath();
        bx.rect(x, yy, ww, hh);
        bx.fill();
      }
    }
  };

  let yy = 0;
  for (const h of rows) {
    let x = -Math.floor(rnd() * 90);
    while (x < size) {
      const w = 60 + Math.floor(rnd() * rnd() * 190);
      // Each stone's height and seat wander a little, so the courses don't read as brickwork.
      const hh = Math.round(h * (0.78 + rnd() * 0.4));
      const dy = Math.round((rnd() - 0.5) * h * 0.25);
      drawStone(x, yy + dy, Math.min(w, size + 90 - x), hh);
      x += w;
    }
    yy += h;
  }
  return { map: tex(cc, true), bump: tex(bc, false) };
}

/** Fine gravel: a soft speckled field for the courtyard and the terrace floor. */
export function makeGravelTexture(seed = 9): THREE.CanvasTexture | null {
  const size = 256;
  const c = canvas(size);
  if (!c) return null;
  const [cv, ctx] = c;
  const rnd = mulberry32(seed);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 9000; i++) {
    const v = 190 + Math.floor(rnd() * 66);
    ctx.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
    ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  return tex(cv, true);
}
