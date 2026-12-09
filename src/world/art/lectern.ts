import * as THREE from "three";
import type { AboutBook } from "@/content/types";
import { LECTERN } from "../layout";
import { look } from "../look";
import { fontFamilies } from "../build/text";

/**
 * The book on the portico stand: a block of pale marble with a V cut into
 * its top, and a large leather-bound book lying open in the V, its two pages
 * typeset from `site.about` and signed at the foot of the second.
 *
 * Built in the slot's own frame (floor at y = 0, the reader out along +Z);
 * art.ts places the group on the slot. The spine runs front to back. Each
 * half of the book is built flat in a "half" frame (x out from the spine,
 * y up off the stone) and turned up by `LECTERN.vee`, then the whole book
 * leans `LECTERN.tilt` toward the reader; the block's top is cut to the
 * same two planes, so the boards sit flush on the stone.
 *
 * Both pages are one canvas, drawn once the book fonts are in (`load`).
 *
 * Behind it, on the wall `LECTERN.wallGap` back, an arched niche painted
 * Aegean blue, so the book and the stone stand out from the plaster.
 */

export interface Lectern {
  group: THREE.Group;
  /** The middle of the open pages, in the slot's frame: where a glide looks. */
  centre: THREE.Vector3;
  /** Draws the pages once the fonts have loaded (or after a short wait, with fallbacks). */
  load(): Promise<void>;
  dispose(): void;
}

const LEATHER = "#4a2d21";
const EDGES = "#e8ddc6";
const PAPER = "#f4ecda";
const INK = "#221b12";
/** Pen ink for the signature: a blue-black, not the printed ink. */
const PEN = "#1c2435";
/** The drop cap, the rule under the title and the folios. */
const RUBRIC = "#7a2e1f";
const RIBBON = "#7d1f22";
/** The niche behind the stand: Aegean limewash, edged with a band of bright plaster. */
const NICHE = "#35609a";
const NICHE_EDGE = "#f6f1e8";

/** Board thickness, the leaves under each open page, and how far out from the spine the page curls down into the gutter. */
const COVER = 0.012;
const LEAVES = 0.034;
const GUTTER = 0.07;
/** The boards overhang the leaves at the fore-edge, and at the head and tail. */
const SQUARE_X = 0.012;
const SQUARE_Z = 0.014;
/** Segments across a page, for the gutter curl. */
const SEG = 24;

/** Page layout in design units: every page is drawn as 1024 wide and scaled to the canvas. */
const DW = 1024;
const MARGIN = { outer: 96, inner: 124, top: 118, bottom: 128 };

const _v = new THREE.Vector3();

export function buildLectern(about: AboutBook, pagePx: number): Lectern {
  const [W, H] = LECTERN.page;
  const vee = THREE.MathUtils.degToRad(LECTERN.vee);
  const tilt = THREE.MathUtils.degToRad(LECTERN.tilt);
  const group = new THREE.Group();
  group.name = "lectern";

  // The book's frame: on the gutter line at the top of the stone, leaning toward the reader.
  const bookFrame = new THREE.Matrix4().makeTranslation(0, LECTERN.spine, 0).multiply(new THREE.Matrix4().makeRotationX(tilt));
  const halfFrame = (side: 1 | -1) => bookFrame.clone().multiply(new THREE.Matrix4().makeRotationZ(side * vee));

  /* ── Materials ── */
  const a = look.interior.ambient;
  const marbleTex = makeMarble();
  const marble = new THREE.MeshStandardMaterial({ color: marbleTex ? "#ffffff" : "#eee3da", map: marbleTex, roughness: 0.55 });
  marble.emissive.set("#eee3da").multiplyScalar(a * 0.5);
  const leather = new THREE.MeshStandardMaterial({ color: LEATHER, roughness: 0.62 });
  leather.emissive.set(LEATHER).multiplyScalar(a * 0.4);
  const edges = new THREE.MeshStandardMaterial({ color: EDGES, roughness: 0.95 });
  edges.emissive.set(EDGES).multiplyScalar(a * 0.5);
  const ribbon = new THREE.MeshStandardMaterial({ color: RIBBON, roughness: 0.7 });

  const pw = Math.round(pagePx);
  const ph = Math.round((pw * H) / W);
  const canvas = document.createElement("canvas");
  canvas.width = pw * 2;
  canvas.height = ph;
  const pagesTex = new THREE.CanvasTexture(canvas);
  pagesTex.colorSpace = THREE.SRGBColorSpace;
  pagesTex.anisotropy = 8;
  pagesTex.generateMipmaps = true;
  pagesTex.minFilter = THREE.LinearMipmapLinearFilter;
  // The pages glow a touch, like the plaster, so they read under the pendant.
  const pages = new THREE.MeshStandardMaterial({ map: pagesTex, roughness: 0.92, emissive: "#ffffff", emissiveMap: pagesTex, emissiveIntensity: 0.1 + a * 0.5 });
  {
    const g = canvas.getContext("2d")!;
    g.fillStyle = PAPER;
    g.fillRect(0, 0, canvas.width, canvas.height);
  }

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `lectern:${name}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  /* ── The stone: one block, two columns wide, its top cut to the planes the book lies on ── */
  {
    const [bw, bd] = LECTERN.block;
    // Each half's plane through the gutter line, tipped by vee and tilt: y at (x, z).
    const planes = ([-1, 1] as const).map((side) => {
      const n = _v.set(0, 1, 0).applyMatrix4(new THREE.Matrix4().extractRotation(halfFrame(side)));
      const nx = n.x, ny = n.y, nz = n.z;
      return (x: number, z: number) => LECTERN.spine - (nx * x + nz * z) / ny;
    });
    const geo = new THREE.BoxGeometry(bw, 1, bd, 2, 1, 1).translate(0, 0.5, 0).toNonIndexed();
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      if (pos.getY(i) > 0.5) pos.setY(i, planes[x < 0 ? 0 : 1]!(x, pos.getZ(i)) - 0.001);
    }
    geo.computeVertexNormals(); // non-indexed: flat, so the V keeps its crease
    planarUVs(geo, 0.6);
    add(geo, marble, "stone");
  }

  /* ── The book ── */
  /** Height of the open page above the stone at `u` metres out from the spine. */
  const pageTop = (u: number) => {
    const t = Math.min(u / GUTTER, 1);
    return COVER + LEAVES * (1 - (1 - t) * (1 - t)) + 0.004 * Math.sin((Math.PI * u) / W);
  };
  for (const side of [-1, 1] as const) {
    const m = halfFrame(side);
    // The board under this half.
    const board = new THREE.BoxGeometry(W + SQUARE_X, COVER, H + SQUARE_Z * 2).translate((side * (W + SQUARE_X)) / 2, COVER / 2, 0);
    add(board.applyMatrix4(m), leather, "board");
    // The leaves: the page profile, extruded from head to tail. ExtrudeGeometry
    // turns a clockwise outline round, so the mirrored half needs no fixing.
    const outline = new THREE.Shape();
    outline.moveTo(0, COVER - 0.001);
    for (let i = 0; i <= SEG; i++) {
      const u = (W * i) / SEG;
      outline.lineTo(side * u, pageTop(u));
    }
    outline.lineTo(side * W, COVER - 0.001);
    outline.closePath();
    const leaves = new THREE.ExtrudeGeometry(outline, { depth: H, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -H / 2);
    add(leaves.applyMatrix4(m), edges, "leaves");
    // The open page itself, following the curl, with this half of the canvas on it.
    add(pageSurface(side, W, H, pageTop).applyMatrix4(m), pages, side < 0 ? "verso" : "recto");
  }
  // The rounded spine, showing where the book overhangs the stone at head and tail.
  const spine = new THREE.CylinderGeometry(0.02, 0.02, H + SQUARE_Z * 2, 16, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, COVER * 0.5, 0);
  add(spine.applyMatrix4(bookFrame), leather, "spine");
  // A ribbon out of the gutter at the tail, hanging over the front of the stone.
  {
    const tail = new THREE.Vector3(0.03, COVER + 0.002, H / 2 + SQUARE_Z).applyMatrix4(bookFrame);
    const len = 0.11;
    const r = new THREE.BoxGeometry(0.01, len, 0.0015).translate(tail.x, tail.y - len / 2, tail.z + 0.004);
    add(r, ribbon, "ribbon");
  }

  /* ── The niche on the wall behind: a blue arch inside a band of bright plaster ── */
  const limewash = makeLimewash();
  const niche = new THREE.MeshStandardMaterial({ color: NICHE, map: limewash, roughness: 0.95 });
  niche.emissive.set(NICHE).multiplyScalar(a * 0.8);
  const nicheEdge = new THREE.MeshStandardMaterial({ color: NICHE_EDGE, roughness: 0.95 });
  nicheEdge.emissive.set(NICHE_EDGE).multiplyScalar(a);
  {
    const [nw, nh] = LECTERN.niche;
    const band = 0.07;
    const wall = -LECTERN.wallGap;
    const edge = add(archGeometry(nw + band * 2, nh + band), nicheEdge, "niche-edge");
    edge.position.z = wall + 0.002;
    edge.castShadow = false;
    const blue = add(archGeometry(nw, nh), niche, "niche");
    blue.position.z = wall + 0.004;
    blue.castShadow = false;
  }

  const centre = new THREE.Vector3(0, LECTERN.spine + 0.06, 0);

  let drawn = false;
  const draw = () => {
    drawPages(canvas, pw, ph, about);
    pagesTex.needsUpdate = true;
    drawn = true;
  };

  return {
    group,
    centre,
    async load() {
      // Wait for the Garamond and the hand, but not for long: past that the
      // pages go down in the fallbacks and are redrawn when the fonts land.
      const fonts = bookFontsReady();
      const inTime = await Promise.race([fonts.then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 2500))]);
      draw();
      if (!inTime) void fonts.then(() => drawn && draw());
    },
    dispose() {
      for (const mat of [marble, leather, edges, ribbon, pages, niche, nicheEdge]) mat.dispose();
      marbleTex?.dispose();
      limewash?.dispose();
      pagesTex.dispose();
    },
  };
}

/** One open page: a strip across the page, curled into the gutter by `top`, UV'd onto its half of the canvas. */
function pageSurface(side: 1 | -1, W: number, H: number, top: (u: number) => number): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= SEG; i++) {
    const u = (W * i) / SEG;
    for (const z of [-H / 2, H / 2]) {
      pos.push(side * u, top(u) + 0.0008, z);
      // The left page is the canvas's left half with its fore-edge at x = 0;
      // the head of the page (canvas top) is the far end of the book.
      uv.push(side < 0 ? 0.5 - (0.5 * u) / W : 0.5 + (0.5 * u) / W, 0.5 - z / H);
    }
  }
  for (let i = 0; i < SEG; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    // Wound so the face looks up off the page on both halves.
    if (side > 0) index.push(a, b, c, c, b, d);
    else index.push(a, c, b, c, d, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * Resolves when the book face (roman and italic) and the signature hand have
 * loaded. Each waits on its own family only, not the whole stack: next/font's
 * "Fallback" faces are `local()` fonts that fail where they aren't installed
 * (Linux, Android), and a failure anywhere in the list rejects the load at
 * once, before the real face has arrived.
 */
export function bookFontsReady(): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) return Promise.resolve();
  const first = (stack: string) => stack.split(",")[0]!.trim();
  const { book, hand } = fontFamilies();
  const faces = [`600 40px ${first(book)}`, `italic 600 40px ${first(book)}`, `italic 700 40px ${first(book)}`, `400 40px ${first(hand)}`];
  return Promise.all(faces.map((f) => document.fonts.load(f).catch(() => []))).then(() => undefined);
}

/* ── Typesetting ─────────────────────────────────────────────────────── */

interface SetLine {
  words: string[];
  x: number;
  width: number;
  /** Stretch the gaps to fill the measure (every line of a paragraph but its last). */
  justify: boolean;
  baseline: number;
}

interface Setting {
  lines: SetLine[];
  /** Baseline of the last line. */
  bottom: number;
  cap?: { letter: string; size: number; x: number; baseline: number };
}

/**
 * Sets paragraphs into a column: justified, first lines indented after the
 * first paragraph, and an optional three-line drop cap on the first.
 */
function setColumn(g: CanvasRenderingContext2D, paras: string[], opts: { font: string; size: number; x: number; width: number; top: number; dropCap: boolean }): Setting {
  const { size, x, width } = opts;
  const lh = size * 1.42;
  const indent = size * 1.4;
  g.font = opts.font;
  let baseline = opts.top + size;
  const lines: SetLine[] = [];
  let cap: Setting["cap"];
  let capLines = 0;
  let capW = 0;
  paras.forEach((para, pi) => {
    let text = para.trim();
    if (pi === 0 && opts.dropCap && text.length > 1) {
      const letter = text[0]!;
      text = text.slice(1);
      // Size the cap so it runs from the cap height of the first line to the third line's baseline.
      g.font = `600 100px ${fontOf(opts.font)}`;
      const a100 = g.measureText(letter).actualBoundingBoxAscent || 70;
      g.font = opts.font;
      const bodyCap = g.measureText("H").actualBoundingBoxAscent || size * 0.65;
      const capSize = (100 * (2 * lh + bodyCap)) / a100;
      g.font = `600 ${capSize}px ${fontOf(opts.font)}`;
      capW = g.measureText(letter).width + size * 0.35;
      g.font = opts.font;
      cap = { letter, size: capSize, x, baseline: baseline + 2 * lh };
      capLines = 3;
    }
    const words = text.split(/\s+/).filter(Boolean);
    const space = g.measureText(" ").width;
    let line: string[] = [];
    let lineW = 0;
    let first = true;
    const measureFor = () => {
      const inset = capLines > 0 ? capW : first && pi > 0 ? indent : 0;
      return { inset, avail: width - inset };
    };
    const flush = (last: boolean) => {
      const { inset } = measureFor();
      lines.push({ words: line, x: x + inset, width: width - inset, justify: !last, baseline });
      baseline += lh;
      if (capLines > 0) capLines--;
      first = false;
      line = [];
      lineW = 0;
    };
    for (const w of words) {
      const ww = g.measureText(w).width;
      const next = line.length ? lineW + space + ww : ww;
      if (line.length && next > measureFor().avail) {
        flush(false);
        line = [w];
        lineW = ww;
      } else {
        line.push(w);
        lineW = next;
      }
    }
    if (line.length) flush(true);
  });
  return { lines, bottom: baseline - lh, cap };
}

/** The family list out of a canvas font shorthand ("500 36px <families>"). */
function fontOf(font: string): string {
  return font.replace(/^.*?\d+(\.\d+)?px\s+/, "");
}

function drawSetting(g: CanvasRenderingContext2D, s: Setting, font: string) {
  g.font = font;
  g.fillStyle = INK;
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  const space = g.measureText(" ").width;
  for (const l of s.lines) {
    const widths = l.words.map((w) => g.measureText(w).width);
    const total = widths.reduce((n, w) => n + w, 0);
    let gap = space;
    // Justify, unless the line is so short the gaps would open into rivers.
    if (l.justify && l.words.length > 1) {
      const stretched = (l.width - total) / (l.words.length - 1);
      if (stretched < space * 2.6) gap = stretched;
    }
    let cx = l.x;
    l.words.forEach((w, i) => {
      g.fillText(w, cx, l.baseline);
      cx += widths[i]! + gap;
    });
  }
  if (s.cap) {
    g.save();
    g.font = `600 ${s.cap.size}px ${fontOf(font)}`;
    g.fillStyle = RUBRIC;
    g.fillText(s.cap.letter, s.cap.x, s.cap.baseline);
    g.restore();
  }
}

function drawPages(canvas: HTMLCanvasElement, pw: number, ph: number, about: AboutBook) {
  const g = canvas.getContext("2d")!;
  const { book, hand } = fontFamilies();
  const k = pw / DW;
  const DH = ph / k;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);

  for (const side of [-1, 1] as const) {
    g.setTransform(k, 0, 0, k, side < 0 ? 0 : pw, 0);
    paper(g, DH, side);
  }

  const colW = DW - MARGIN.outer - MARGIN.inner;
  const leftX = MARGIN.outer;
  const rightX = MARGIN.inner;
  const floor = DH - MARGIN.bottom;

  // The title block on the left page: the heading, then a short rule with a lozenge.
  const titleSize = 104;
  const titleBase = MARGIN.top + titleSize * 0.8;
  const ruleY = titleBase + 40;
  const bodyTop = ruleY + 46;

  // Pick the largest body size at which both pages fit, signature and all.
  const sigSize = 150;
  const sigBlock = sigSize * 0.9 + 64;
  const fit = (size: number) => {
    const font = `600 ${size}px ${book}`;
    return {
      size,
      font,
      left: setColumn(g, about.pages[0], { font, size, x: leftX, width: colW, top: bodyTop, dropCap: true }),
      right: setColumn(g, about.pages[1], { font, size, x: rightX, width: colW, top: MARGIN.top, dropCap: false }),
    };
  };
  let set = fit(50);
  while (set.size > 26 && (set.left.bottom > floor || set.right.bottom + sigBlock > floor)) set = fit(set.size - 1);
  const { size, font, left, right } = set;

  // Left page.
  g.setTransform(k, 0, 0, k, 0, 0);
  g.fillStyle = INK;
  g.textBaseline = "alphabetic";
  g.textAlign = "left";
  g.font = `italic 700 ${titleSize}px ${book}`;
  g.fillText(about.title, leftX, titleBase);
  g.fillStyle = RUBRIC;
  g.fillRect(leftX, ruleY, 150, 2.5);
  g.save();
  g.translate(leftX + 172, ruleY + 1.25);
  g.rotate(Math.PI / 4);
  g.fillRect(-6, -6, 12, 12);
  g.restore();
  drawSetting(g, left, font);
  folio(g, "i", DH, book, -1);

  // Right page: the rest, then the signature in pen.
  g.setTransform(k, 0, 0, k, pw, 0);
  drawSetting(g, right, font);
  const sigBase = Math.min(floor - 58, right.bottom + size * 0.6 + sigSize * 0.75);
  g.textAlign = "right";
  g.fillStyle = PEN;
  g.font = `400 ${sigSize}px ${hand}`;
  g.fillText(about.signature, rightX + colW, sigBase);
  if (about.signed) {
    g.fillStyle = INK;
    g.font = `italic 600 ${Math.round(size * 0.82)}px ${book}`;
    g.fillText(about.signed, rightX + colW, sigBase + 56);
  }
  g.textAlign = "left";
  folio(g, "ii", DH, book, 1);
  g.setTransform(1, 0, 0, 1, 0, 0);
}

/** Cream paper, shaded into the gutter and a touch at the fore-edge. */
function paper(g: CanvasRenderingContext2D, DH: number, side: 1 | -1) {
  g.fillStyle = PAPER;
  g.fillRect(0, 0, DW, DH);
  const gutterX = side < 0 ? DW : 0;
  const shade = g.createLinearGradient(gutterX, 0, side < 0 ? DW - 150 : 150, 0);
  shade.addColorStop(0, "rgba(96, 70, 38, 0.26)");
  shade.addColorStop(1, "rgba(96, 70, 38, 0)");
  g.fillStyle = shade;
  g.fillRect(0, 0, DW, DH);
  const foreX = side < 0 ? 0 : DW;
  const fore = g.createLinearGradient(foreX, 0, foreX + (side < 0 ? 40 : -40), 0);
  fore.addColorStop(0, "rgba(96, 70, 38, 0.08)");
  fore.addColorStop(1, "rgba(96, 70, 38, 0)");
  g.fillStyle = fore;
  g.fillRect(0, 0, DW, DH);
}

function folio(g: CanvasRenderingContext2D, text: string, DH: number, book: string, side: 1 | -1) {
  g.save();
  g.fillStyle = RUBRIC;
  g.textAlign = "center";
  g.font = `italic 600 32px ${book}`;
  const col = DW - MARGIN.outer - MARGIN.inner;
  const x = (side < 0 ? MARGIN.outer : MARGIN.inner) + col / 2;
  g.fillText(text, x, DH - MARGIN.bottom / 2 + 10);
  g.restore();
}

/** Projects UVs from position along each face's main axis, one texture tile per `tile` metres. */
function planarUVs(geo: THREE.BufferGeometry, tile: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (ay >= ax && ay >= az) uv.setXY(i, x / tile, z / tile);
    else if (ax >= az) uv.setXY(i, z / tile, y / tile);
    else uv.setXY(i, x / tile, y / tile);
  }
  uv.needsUpdate = true;
}

/** An arch standing on the floor, `w` wide and `h` to the crown, facing +Z; UVs are metres. */
function archGeometry(w: number, h: number): THREE.ShapeGeometry {
  const r = w / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-r, 0);
  shape.lineTo(r, 0);
  shape.lineTo(r, h - r);
  shape.absarc(0, h - r, r, 0, Math.PI, false);
  shape.lineTo(-r, 0);
  return new THREE.ShapeGeometry(shape, 24);
}

/** Limewash: a soft mottle round white, tinted by the material's colour. Null without a DOM. */
function makeLimewash(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#e9e9e9";
  g.fillRect(0, 0, S, S);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 120; i++) {
    const x = rnd() * S, y = rnd() * S, rad = 10 + rnd() * 60;
    // Wrap each blot round the edges so the tile repeats without a seam.
    const tone = rnd() > 0.5 ? "255, 255, 255" : "200, 200, 200";
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        const b = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        b.addColorStop(0, `rgba(${tone}, 0.35)`);
        b.addColorStop(1, `rgba(${tone}, 0)`);
        g.fillStyle = b;
        g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.8, 0.8);
  return t;
}

/** A pale pink marble: soft cloud with a few grey-rose veins. Null without a DOM. */
function makeMarble(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const bg = g.createLinearGradient(0, 0, S, S);
  bg.addColorStop(0, "#f3e9e1");
  bg.addColorStop(1, "#eadcd2");
  g.fillStyle = bg;
  g.fillRect(0, 0, S, S);
  // A seeded generator, so the stone is the same on every visit.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * S, y = rnd() * S, r = 20 + rnd() * 90;
    const blot = g.createRadialGradient(x, y, 0, x, y, r);
    // Fade to the same colour at zero alpha: fading to transparent black greys the edge into a ring.
    const tint = rnd() > 0.6 ? "228, 202, 188" : "255, 252, 248";
    blot.addColorStop(0, `rgba(${tint}, ${tint.startsWith("228") ? 0.14 : 0.3})`);
    blot.addColorStop(1, `rgba(${tint}, 0)`);
    g.fillStyle = blot;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.lineCap = "round";
  for (let i = 0; i < 9; i++) {
    g.strokeStyle = rnd() > 0.4 ? `rgba(190, 160, 148, ${0.14 + rnd() * 0.16})` : `rgba(168, 160, 156, ${0.1 + rnd() * 0.12})`;
    g.lineWidth = 0.6 + rnd() * 2.2;
    g.beginPath();
    let x = rnd() * S, y = rnd() * S;
    g.moveTo(x, y);
    for (let j = 0; j < 6; j++) {
      const nx = x + (rnd() - 0.3) * 160, ny = y + (rnd() - 0.5) * 120;
      g.quadraticCurveTo(x + (rnd() - 0.5) * 80, y + (rnd() - 0.5) * 80, nx, ny);
      x = nx;
      y = ny;
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
