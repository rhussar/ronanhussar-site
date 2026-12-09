import * as THREE from "three";

/**
 * In-world text is drawn onto canvas textures with the site's own fonts.
 * One atlas per room packs all of that room's plaques into a single texture,
 * so the labels cost one texture upload and share a material.
 */

export interface PlaqueSpec {
  id: string;
  title: string;
  /** Small italic line under the title (date · medium). */
  meta?: string;
  body: string;
  /** Plaque size in metres; the texture region is sized to match. */
  width: number;
  height: number;
  theme?: "light" | "dark";
  /** Text scale multiplier (title walls use 1.6). */
  scale?: number;
}

export interface AtlasRegion {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export interface Atlas {
  texture: THREE.CanvasTexture;
  regions: Map<string, AtlasRegion>;
  size: number;
}

const PX_PER_M = 320;

export function fontFamilies(): { display: string; text: string; book: string; hand: string } {
  if (typeof getComputedStyle === "undefined") return { display: "serif", text: "sans-serif", book: "serif", hand: "cursive" };
  const cs = getComputedStyle(document.documentElement);
  const display = cs.getPropertyValue("--font-display").trim() || "Georgia, serif";
  const text = cs.getPropertyValue("--font-text").trim() || "system-ui, sans-serif";
  // The book on the portico stand (art/lectern.ts): a Garamond, and a hand for the signature.
  const book = cs.getPropertyValue("--font-book").trim() || "Georgia, serif";
  const hand = cs.getPropertyValue("--font-hand").trim() || "cursive";
  return { display, text, book, hand };
}

export async function ensureFonts(): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  const { display, text } = fontFamilies();
  try {
    await Promise.all([
      document.fonts.load(`600 40px ${display}`),
      document.fonts.load(`400 24px ${text}`),
      document.fonts.load(`italic 400 24px ${text}`),
    ]);
  } catch {
    /* fall back to whatever is loaded */
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\n+/)) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = "";
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && line) {
        out.push(line);
        line = w;
      } else line = test;
    }
    if (line) out.push(line);
    out.push("");
  }
  while (out.length && out[out.length - 1] === "") out.pop();
  return out;
}

export function drawPlaque(ctx: CanvasRenderingContext2D, spec: PlaqueSpec, x: number, y: number, w: number, h: number) {
  const dark = spec.theme === "dark";
  const fonts = fontFamilies();
  const s = spec.scale ?? 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = dark ? "#242322" : "#f7f4ee";
  ctx.fillRect(0, 0, w, h);
  const pad = Math.round(0.06 * PX_PER_M * s);
  ctx.fillStyle = dark ? "#f2efe9" : "#1f1e1c";
  ctx.textBaseline = "top";
  let cy = pad;
  const titleSize = Math.round(0.075 * PX_PER_M * s);
  ctx.font = `600 ${titleSize}px ${fonts.display}`;
  for (const line of wrap(ctx, spec.title, w - pad * 2)) {
    ctx.fillText(line, pad, cy);
    cy += titleSize * 1.15;
  }
  if (spec.meta) {
    const metaSize = Math.round(0.042 * PX_PER_M * s);
    ctx.font = `italic 400 ${metaSize}px ${fonts.text}`;
    ctx.fillStyle = dark ? "#b9b5ad" : "#6b675f";
    cy += metaSize * 0.3;
    for (const line of wrap(ctx, spec.meta, w - pad * 2)) {
      ctx.fillText(line, pad, cy);
      cy += metaSize * 1.3;
    }
    ctx.fillStyle = dark ? "#f2efe9" : "#1f1e1c";
  }
  const bodySize = Math.round(0.046 * PX_PER_M * s);
  ctx.font = `400 ${bodySize}px ${fonts.text}`;
  cy += bodySize * 0.6;
  for (const line of wrap(ctx, spec.body, w - pad * 2)) {
    if (cy + bodySize > h - pad) break;
    ctx.fillText(line, pad, cy);
    cy += bodySize * 1.4;
  }
  ctx.restore();
}

/**
 * Pack plaques into one square atlas by rows (shelf packing). Plaques are
 * sorted by height so rows waste little. Returns the texture and UV regions.
 */
export function buildAtlas(specs: PlaqueSpec[], maxSize = 2048): Atlas {
  const items = specs.map((s) => ({
    spec: s,
    w: Math.min(maxSize, Math.round(s.width * PX_PER_M)),
    h: Math.min(maxSize, Math.round(s.height * PX_PER_M)),
  }));
  items.sort((a, b) => b.h - a.h);
  // Try sizes 512 → maxSize until everything fits.
  let size = 512;
  let placed: Array<{ x: number; y: number; w: number; h: number; spec: PlaqueSpec }> = [];
  for (; size <= maxSize; size *= 2) {
    placed = [];
    let x = 0, y = 0, rowH = 0;
    let ok = true;
    for (const it of items) {
      if (x + it.w > size) {
        x = 0;
        y += rowH + 2;
        rowH = 0;
      }
      if (y + it.h > size) {
        ok = false;
        break;
      }
      placed.push({ x, y, w: it.w, h: it.h, spec: it.spec });
      x += it.w + 2;
      rowH = Math.max(rowH, it.h);
    }
    if (ok) break;
  }
  size = Math.min(size, maxSize);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);
  const regions = new Map<string, AtlasRegion>();
  for (const p of placed) {
    drawPlaque(ctx, p.spec, p.x, p.y, p.w, p.h);
    regions.set(p.spec.id, {
      u0: p.x / size,
      v0: 1 - (p.y + p.h) / size,
      u1: (p.x + p.w) / size,
      v1: 1 - p.y / size,
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return { texture, regions, size };
}

/** A plane whose UVs point at one atlas region. */
export function plaqueMesh(atlas: Atlas, id: string, width: number, height: number, material: THREE.Material): THREE.Mesh {
  const r = atlas.regions.get(id);
  const g = new THREE.PlaneGeometry(width, height);
  if (r) {
    const uv = g.attributes.uv as THREE.BufferAttribute;
    // PlaneGeometry UVs: (0,1),(1,1),(0,0),(1,0)
    uv.setXY(0, r.u0, r.v1);
    uv.setXY(1, r.u1, r.v1);
    uv.setXY(2, r.u0, r.v0);
    uv.setXY(3, r.u1, r.v0);
    uv.needsUpdate = true;
  }
  const m = new THREE.Mesh(g, material);
  m.name = `plaque:${id}`;
  return m;
}
