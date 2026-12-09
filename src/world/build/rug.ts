import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Prop } from "../layout";
import { look } from "../look";
import { mulberry32 } from "./flora";

/**
 * A Greek oriental rug (the `rug` prop): a hand-knotted carpet with a
 * meander (Greek key) main border between narrow guard stripes, a field
 * with a stepped-lozenge medallion, anchor pendants, corner spandrels and
 * a scatter of small motifs, and a knotted fringe on the two short ends.
 * The face is drawn on a canvas at build time; `params.palette` picks the
 * colourway, `width` runs along local X and `depth` along local Z.
 */

interface Palette {
  field: string;
  border: string;
  medallion: string;
  accent: string;
  ivory: string;
  outline: string;
}

const PALETTES: Record<string, Palette> = {
  crimson: { field: "#8e2a22", border: "#1f2f4a", medallion: "#1f2f4a", accent: "#c99a45", ivory: "#eadfc6", outline: "#2a1712" },
  indigo: { field: "#243a5e", border: "#8e2a22", medallion: "#8e2a22", accent: "#c99a45", ivory: "#e8dcc2", outline: "#151c2b" },
  ivory: { field: "#e2d3b4", border: "#7a2b22", medallion: "#2f4461", accent: "#b9853f", ivory: "#f1e8d6", outline: "#3a2219" },
  rust: { field: "#a4452c", border: "#2c2a3a", medallion: "#e4d6b8", accent: "#d3a453", ivory: "#eee3cc", outline: "#2a1812" },
  sage: { field: "#5e6a4c", border: "#7a2b22", medallion: "#e2d4b6", accent: "#c99a45", ivory: "#ece2cc", outline: "#23241a" },
  night: { field: "#4a1c1a", border: "#1b1f2c", medallion: "#1b1f2c", accent: "#9c7a44", ivory: "#b9ab90", outline: "#120c0b" },
};

/** Canvas pixels per metre of rug, capped so the long side stays within `MAX_PX`. */
const PPM = 220;
const MAX_PX = 1024;
const H = 0.012;
const FRINGE = 0.07;

export function makeRug(p: Prop): THREE.Group {
  const W = Number(p.params?.width ?? 2.6), D = Number(p.params?.depth ?? 2.0);
  const pal = PALETTES[String(p.params?.palette ?? "crimson")] ?? PALETTES.crimson!;
  const lift = look.interior.ambient * 0.35;
  const grp = new THREE.Group();

  // The pile: a thin slab in the border colour, its top face carrying the drawing.
  const body = new THREE.MeshStandardMaterial({ color: pal.border, roughness: 1 });
  body.emissive.set(pal.border).multiplyScalar(lift);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W, H, D).translate(0, H / 2, 0), body);
  slab.receiveShadow = true;
  grp.add(slab);

  const map = drawRug(W, D, pal, Math.round(W * 131 + D * 17));
  const face = new THREE.MeshStandardMaterial({ roughness: 1, color: map ? "#ffffff" : pal.field });
  if (map) {
    face.map = map;
    face.emissiveMap = map;
    face.emissive.set("#ffffff").multiplyScalar(lift);
  }
  const top = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2).translate(0, H + 0.0005, 0), face);
  top.receiveShadow = true;
  grp.add(top);

  // Fringe: knotted warp ends standing out past the two short ends.
  const alongX = W < D; // the short ends face ±Z when the rug is longer in Z
  const span = alongX ? W : D, end = (alongX ? D : W) / 2;
  const tufts: THREE.BufferGeometry[] = [];
  const n = Math.floor(span / 0.028);
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const t = -span / 2 + (i + 0.5) * (span / n);
      const g = alongX ? new THREE.BoxGeometry(0.009, 0.004, FRINGE) : new THREE.BoxGeometry(FRINGE, 0.004, 0.009);
      const out = end + FRINGE / 2 - 0.004;
      g.translate(alongX ? t : s * out, 0.002, alongX ? s * out : t);
      tufts.push(g);
    }
  }
  const fringeMat = new THREE.MeshStandardMaterial({ color: pal.ivory, roughness: 1 });
  fringeMat.emissive.set(pal.ivory).multiplyScalar(lift);
  const fringe = new THREE.Mesh(mergeGeometries(tufts, false)!, fringeMat);
  for (const g of tufts) g.dispose();
  grp.add(fringe);

  grp.traverse((o) => { o.castShadow = false; });
  grp.userData.dispose = () => { body.dispose(); face.dispose(); fringeMat.dispose(); map?.dispose(); };
  return grp;
}

/** Draw the rug's face: canvas X is local X (width), canvas Y is local Z (depth). */
function drawRug(W: number, D: number, pal: Palette, seed: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const ppm = Math.min(PPM, MAX_PX / Math.max(W, D));
  const cw = Math.round(W * ppm), ch = Math.round(D * ppm);
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  const x = c.getContext("2d");
  if (!x) return null;
  const rnd = mulberry32(seed);
  const m = (v: number) => v * ppm;

  // Bands from the edge in: outer guard, main (meander) border, inner guard.
  const short = Math.min(W, D);
  const guard = m(Math.max(0.04, short * 0.018));
  const main = m(Math.max(0.12, short * 0.075));
  const rule = Math.max(1.5, m(0.008));

  x.fillStyle = pal.outline;
  x.fillRect(0, 0, cw, ch);
  // Outer guard: ivory with a row of small accent diamonds.
  let o = rule;
  x.fillStyle = pal.ivory;
  x.fillRect(o, o, cw - 2 * o, ch - 2 * o);
  guardDiamonds(x, o, guard, cw, ch, pal.field);
  o += guard;
  x.fillStyle = pal.outline;
  x.fillRect(o, o, cw - 2 * o, ch - 2 * o);
  o += rule;
  // Main border in the border colour, with the running key in ivory.
  x.fillStyle = pal.border;
  x.fillRect(o, o, cw - 2 * o, ch - 2 * o);
  const b0 = o;
  meanderFrame(x, b0, main, cw, ch, pal.ivory, pal.accent);
  o += main;
  x.fillStyle = pal.outline;
  x.fillRect(o, o, cw - 2 * o, ch - 2 * o);
  o += rule;
  // Inner guard: accent with ivory dots.
  x.fillStyle = pal.accent;
  x.fillRect(o, o, cw - 2 * o, ch - 2 * o);
  guardDots(x, o, guard * 0.7, cw, ch, pal.ivory);
  o += guard * 0.7;
  x.fillStyle = pal.outline;
  x.fillRect(o, o, cw - 2 * o, ch - 2 * o);
  o += rule;

  // The field, with a faint abrash: the wool's dye lots running across the rug.
  const fx = o, fy = o, fw = cw - 2 * o, fh = ch - 2 * o;
  x.fillStyle = pal.field;
  x.fillRect(fx, fy, fw, fh);
  const longY = fh >= fw;
  for (let t = 0; t < (longY ? fh : fw); ) {
    const band = m(0.05 + rnd() * 0.25);
    x.fillStyle = rnd() < 0.5 ? "rgba(0,0,0,0.07)" : "rgba(255,240,220,0.05)";
    if (longY) x.fillRect(fx, fy + t, fw, band);
    else x.fillRect(fx + t, fy, band, fh);
    t += band + m(rnd() * 0.3);
  }

  const cx = fx + fw / 2, cy = fy + fh / 2;
  // Small scattered motifs on a staggered lattice: tiny stepped diamonds and crosses.
  const step = m(0.26);
  for (let j = 0, yy = fy + step / 2; yy < fy + fh; yy += step, j++) {
    for (let xx = fx + step / 2 + (j % 2 ? step / 2 : 0); xx < fx + fw; xx += step) {
      const r = m(0.035);
      if (rnd() < 0.5) {
        stepped(x, xx, yy, r, r * 1.3, 2);
        x.fillStyle = pal.accent;
        x.fill();
      } else {
        x.fillStyle = pal.ivory;
        x.fillRect(xx - r, yy - r * 0.22, 2 * r, r * 0.44);
        x.fillRect(xx - r * 0.22, yy - r, r * 0.44, 2 * r);
      }
    }
  }

  // Corner spandrels: stepped quarter-lozenges in the medallion colour.
  const sa = fw * 0.3, sb = fh * 0.22;
  for (const [sx, sy] of [[fx, fy], [fx + fw, fy], [fx, fy + fh], [fx + fw, fy + fh]] as const) {
    x.save();
    x.beginPath();
    x.rect(fx, fy, fw, fh);
    x.clip();
    layered(x, sx, sy, sa, sb, pal, 5, false);
    x.restore();
  }

  // The medallion: a stepped lozenge along the rug's length, with anchor pendants at its tips.
  const ma = (longY ? fw * 0.36 : fw * 0.26), mb = (longY ? fh * 0.24 : fh * 0.36);
  const along = longY ? [0, 1] : [1, 0];
  const tip = longY ? mb : ma;
  for (const s of [-1, 1]) {
    const px = cx + along[0]! * s * (tip + m(0.1)), py = cy + along[1]! * s * (tip + m(0.1));
    x.fillStyle = pal.outline;
    x.fillRect(px - (along[1]! * m(0.012) + along[0]! * m(0.1)), py - (along[0]! * m(0.012) + along[1]! * m(0.1)), 2 * (along[1]! * m(0.012) + along[0]! * m(0.1)), 2 * (along[0]! * m(0.012) + along[1]! * m(0.1)));
    stepped(x, px, py, m(0.09), m(0.09), 3);
    x.fillStyle = pal.ivory;
    x.fill();
    stepped(x, px, py, m(0.055), m(0.055), 2);
    x.fillStyle = pal.medallion;
    x.fill();
  }
  layered(x, cx, cy, ma, mb, pal, 7, true);
  // An eight-pointed star at the heart.
  star(x, cx, cy, Math.min(ma, mb) * 0.3, pal.ivory);
  star(x, cx, cy, Math.min(ma, mb) * 0.16, pal.accent);

  // Knot grain: fine speckle so it reads as pile, not paint.
  const specks = Math.round((cw * ch) / 5);
  for (let i = 0; i < specks; i++) {
    x.fillStyle = rnd() < 0.5 ? "rgba(0,0,0,0.09)" : "rgba(255,248,235,0.07)";
    x.fillRect(Math.floor(rnd() * cw), Math.floor(rnd() * ch), 1 + Math.floor(rnd() * 2), 1);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** A stepped diamond (the knotted lozenge), as the current path. */
function stepped(x: CanvasRenderingContext2D, cx: number, cy: number, a: number, b: number, n: number) {
  const dx = a / n, dy = b / n;
  const q: Array<[number, number]> = [];
  // Top point to right point: step out, then down.
  for (let i = 0; i < n; i++) {
    q.push([i * dx, -b + i * dy]);
    q.push([(i + 1) * dx, -b + i * dy]);
  }
  q.push([a, 0]);
  const pts = [
    ...q,
    ...q.slice().reverse().map(([u, v]) => [u, -v] as [number, number]),
    ...q.map(([u, v]) => [-u, -v] as [number, number]),
    ...q.slice().reverse().map(([u, v]) => [-u, v] as [number, number]),
  ];
  x.beginPath();
  pts.forEach(([u, v], i) => (i ? x.lineTo(cx + u, cy + v) : x.moveTo(cx + u, cy + v)));
  x.closePath();
}

/** Concentric stepped lozenges: outline, ivory, medallion, accent, field… `n` is the step count. */
function layered(x: CanvasRenderingContext2D, cx: number, cy: number, a: number, b: number, pal: Palette, n: number, inner: boolean) {
  const rings: Array<[number, string]> = [
    [1.0, pal.outline], [0.965, pal.ivory], [0.9, pal.medallion], [0.66, pal.outline], [0.635, pal.accent], [0.56, pal.field],
  ];
  if (inner) rings.push([0.4, pal.ivory], [0.37, pal.medallion]);
  for (const [k, col] of rings) {
    stepped(x, cx, cy, a * k, b * k, n);
    x.fillStyle = col;
    x.fill();
  }
  // Hooks ("latch hooks") along the medallion's outer band.
  x.fillStyle = pal.ivory;
  const hk = Math.min(a, b) * 0.05;
  for (const [u, v] of [[0.78, 0], [-0.78, 0], [0, 0.78], [0, -0.78]] as const) {
    x.fillRect(cx + u * a - hk, cy + v * b - hk, 2 * hk, 2 * hk);
  }
}

function star(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, col: string) {
  x.fillStyle = col;
  x.fillRect(cx - r * 0.7, cy - r * 0.7, r * 1.4, r * 1.4);
  x.save();
  x.translate(cx, cy);
  x.rotate(Math.PI / 4);
  x.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
  x.restore();
}

/**
 * The running Greek key round the main border. Each side is drawn as a
 * horizontal band (rotated for the long sides) of whole periods; the corners
 * get a square rosette so the key turns cleanly.
 */
function meanderFrame(x: CanvasRenderingContext2D, o: number, h: number, cw: number, ch: number, col: string, accent: string) {
  const sides: Array<[number, number, number, number]> = [
    // [origin x, origin y, rotation, length]
    [o + h, o, 0, cw - 2 * o - 2 * h],
    [cw - o - h, ch - o, Math.PI, cw - 2 * o - 2 * h],
    [cw - o, o + h, Math.PI / 2, ch - 2 * o - 2 * h],
    [o, ch - o - h, -Math.PI / 2, ch - 2 * o - 2 * h],
  ];
  for (const [ox, oy, rot, len] of sides) {
    x.save();
    x.translate(ox, oy);
    x.rotate(rot);
    meander(x, len, h, col);
    x.restore();
  }
  for (const [ox, oy] of [[o, o], [cw - o - h, o], [o, ch - o - h], [cw - o - h, ch - o - h]] as const) {
    const cxr = ox + h / 2, cyr = oy + h / 2;
    stepped(x, cxr, cyr, h * 0.38, h * 0.38, 3);
    x.fillStyle = col;
    x.fill();
    stepped(x, cxr, cyr, h * 0.22, h * 0.22, 2);
    x.fillStyle = accent;
    x.fill();
  }
}

/** One band of running key, `len` long and `h` high, in local band coordinates. */
function meander(x: CanvasRenderingContext2D, len: number, h: number, col: string) {
  const u0 = h / 7;
  const periods = Math.max(1, Math.round(len / (6 * u0)));
  const u = len / (6 * periods); // stretch a touch so whole periods fit
  const v = u0; // vertical unit
  const y0 = (h - 5 * v) / 2;
  x.save();
  x.beginPath();
  x.rect(0, 0, len, h);
  x.clip();
  x.strokeStyle = col;
  x.lineWidth = Math.min(u, v);
  x.lineCap = "square";
  x.lineJoin = "miter";
  // Period: baseline in from the previous upstroke, up, over, and spiral in.
  const path: Array<[number, number]> = [[-1.5, 4.5], [4.5, 4.5], [4.5, 0.5], [0.5, 0.5], [0.5, 2.5], [2.5, 2.5]];
  for (let i = -1; i <= periods; i++) {
    x.beginPath();
    path.forEach(([px, py], k) => {
      const X = (i * 6 + px + 0.75) * u, Y = y0 + py * v;
      if (k) x.lineTo(X, Y);
      else x.moveTo(X, Y);
    });
    x.stroke();
  }
  x.restore();
}

/** A row of small diamonds round the outer guard stripe. */
function guardDiamonds(x: CanvasRenderingContext2D, o: number, g: number, cw: number, ch: number, col: string) {
  x.fillStyle = col;
  const r = g * 0.3, gap = g * 1.1;
  const at = (px: number, py: number) => { stepped(x, px, py, r, r, 1); x.fill(); };
  for (let px = o + g; px < cw - o - g / 2; px += gap) { at(px, o + g / 2); at(px, ch - o - g / 2); }
  for (let py = o + g; py < ch - o - g / 2; py += gap) { at(o + g / 2, py); at(cw - o - g / 2, py); }
}

/** A row of dots round the inner guard stripe. */
function guardDots(x: CanvasRenderingContext2D, o: number, g: number, cw: number, ch: number, col: string) {
  x.fillStyle = col;
  const r = Math.max(1, g * 0.2), gap = g * 1.2;
  for (let px = o + g; px < cw - o - g / 2; px += gap) { x.fillRect(px - r, o + g / 2 - r, 2 * r, 2 * r); x.fillRect(px - r, ch - o - g / 2 - r, 2 * r, 2 * r); }
  for (let py = o + g; py < ch - o - g / 2; py += gap) { x.fillRect(o + g / 2 - r, py - r, 2 * r, 2 * r); x.fillRect(cw - o - g / 2 - r, py - r, 2 * r, 2 * r); }
}
