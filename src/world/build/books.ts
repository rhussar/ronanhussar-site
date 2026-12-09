import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Book } from "@/content/types";
import { props, type Prop } from "../layout";
import { look } from "../look";
import { mulberry32 } from "./flora";
import { SHELF_BASE, SHELF_PITCH } from "./props";

/**
 * Fills every `bookshelf` prop with the site's books plus anonymous filler
 * volumes, so a small reading list still makes a grand wall of books. All
 * spines merge into one vertex-coloured mesh; each real book also gets an
 * invisible pick box carrying `userData.target = "book:<id>"`. Fillers are
 * not pickable. Shelves fill to different degrees, with hand-width gaps
 * between runs, a few books slumped against their neighbours, a few lying
 * flat, and the odd bare stretch.
 */

export interface BooksResult {
  group: THREE.Group;
  /**
   * Objects to raycast: an invisible box per real book (target `book:<id>`)
   * and the merged spines themselves (target `bookshelf`), so a tap on a
   * filler still lands on the case.
   */
  pickables: THREE.Object3D[];
  /** How many spines were placed, fillers included (for tests and the debug panel). */
  count: number;
  dispose(): void;
}

/** Cloth and paper spine colours. */
const SPINES = [
  "#8b3a2f", "#b5472f", "#c8763a", "#d9a441", "#e7d3a1", "#f0e9d8", "#6f7f56", "#3f6b5a", "#2f4f6f", "#4a5d8a",
  "#7a6a8f", "#5a3e4a", "#2b2a2a", "#4d4239", "#9c8c72", "#c9b99a", "#a33b46", "#e0c060", "#3b7a8a", "#8a8f94",
];

interface Size { t: number; h: number; d: number }
interface Item { book: Book | null; size: Size }

export function buildBooks(books: Book[]): BooksResult {
  const group = new THREE.Group();
  group.name = "books";
  const pickables: THREE.Object3D[] = [];
  const pickMat = new THREE.MeshBasicMaterial({ visible: false });
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  mat.emissive.set("#ffffff").multiplyScalar(look.interior.ambient * 0.35);
  const geos: THREE.BufferGeometry[] = [];
  const color = new THREE.Color();
  let count = 0;

  const shelves = props.filter((p): p is Prop => p.shape === "bookshelf");
  let next = 0;
  for (const shelf of shelves) {
    const w = Number(shelf.params?.width ?? 3), n = Number(shelf.params?.shelves ?? 4);
    const inner = w - 0.12;
    const rnd = mulberry32(7 + shelf.id.length);
    const yaw = ((shelf.yaw ?? 0) * Math.PI) / 180;
    const base = new THREE.Matrix4().makeRotationY(yaw).setPosition(shelf.at[0], shelf.at[1], shelf.at[2]);

    const place = (item: Item, g: THREE.BufferGeometry, pick: THREE.BufferGeometry | null) => {
      paint(g, color, rnd);
      g.applyMatrix4(base);
      geos.push(g);
      count++;
      if (!pick || !item.book) {
        pick?.dispose();
        return;
      }
      pick.applyMatrix4(base);
      const pm = new THREE.Mesh(pick, pickMat);
      pm.visible = false;
      pm.name = `pick:book:${item.book.id}`;
      pm.userData.target = `book:${item.book.id}`;
      group.add(pm);
      pickables.push(pm);
    };

    // The real books cluster on the shelves nearest eye height, where they
    // are easiest to tap; the top and bottom shelves get a few each.
    const remaining = books.length - next;
    const weights = Array.from({ length: n }, (_, i) => 1.5 - Math.min(1.1, Math.abs(SHELF_BASE + i * SHELF_PITCH + 0.12 - 1.5)));
    const wsum = weights.reduce((a, b) => a + b, 0);
    const perShelf = weights.map((k) => Math.floor((remaining * k) / wsum));
    const mid = weights.indexOf(Math.max(...weights));
    perShelf[mid]! += remaining - perShelf.reduce((a, b) => a + b, 0);

    for (let s = 0; s < n; s++) {
      const y0 = SHELF_BASE + s * SHELF_PITCH;
      const real = books.slice(next, next + perShelf[s]!);
      next += real.length;
      const items: Item[] = real.map((b) => ({ book: b, size: spineSize(b.pages, rnd) }));
      // Fill the shelf to somewhere between half and nearly full with
      // anonymous volumes, slipped in among the real ones.
      const fill = inner * (0.55 + rnd() * 0.35);
      let used = items.reduce((a, it) => a + it.size.t, 0);
      while (used < fill) {
        const size = spineSize(120 + Math.floor(rnd() * 520), rnd);
        items.splice(Math.floor(rnd() * (items.length + 1)), 0, { book: null, size });
        used += size.t;
      }
      const cnt = items.length;
      // One to three gaps per shelf, never right at the start.
      const gaps = cnt < 6 ? 1 : 1 + Math.floor(rnd() * 3);
      const gapAt = new Set<number>();
      while (gapAt.size < gaps && cnt > 2) gapAt.add(2 + Math.floor(rnd() * (cnt - 2)));
      const pose = items.map((it, i) => {
        const lay = i > 0 && !gapAt.has(i + 1) && !gapAt.has(i) && rnd() < 0.08;
        const lean = !lay && gapAt.has(i + 1) && rnd() < 0.7 ? 0.16 + rnd() * 0.12 : 0;
        return { lay, lean, width: lay ? it.size.h : it.size.t + it.size.h * Math.sin(lean) };
      });
      // Consecutive flat books stack, so only the first of a stack takes width.
      for (let i = 1; i < cnt; i++) if (pose[i]!.lay && pose[i - 1]!.lay) pose[i]!.width = 0;
      // Slumps and flat books take more room than upright spines; if the
      // row now overflows, take fillers out from the end until it fits.
      let total = pose.reduce((a, q) => a + q.width, 0);
      while (total > inner - 0.1) {
        let k = items.length - 1;
        while (k >= 0 && items[k]!.book) k--;
        if (k < 0) {
          for (const q of pose) { q.lean = 0; q.lay = false; }
          for (let i = 0; i < items.length; i++) pose[i]!.width = items[i]!.size.t;
          total = pose.reduce((a, q) => a + q.width, 0);
          break;
        }
        items.splice(k, 1);
        pose.splice(k, 1);
        total = pose.reduce((a, q) => a + q.width, 0);
      }
      const cnt2 = items.length;
      const slack = Math.max(0, inner - total - 0.08);
      const gap = Math.min(0.32, slack / gaps);
      const lead = Math.min(0.12, (slack - gap * gaps) * 0.5);
      let x = -inner / 2 + 0.04 + lead;
      let flatStack = 0;
      for (let i = 0; i < cnt2; i++) {
        const it = items[i]!, sz = it.size, { lay, lean } = pose[i]!;
        if (gapAt.has(i)) x += gap;
        color.set(SPINES[Math.floor(rnd() * SPINES.length)]!).multiplyScalar(0.9 + rnd() * 0.2);
        // The real books stand a little proud of the row; the fillers sit back.
        const zOff = it.book ? 0.02 + rnd() * 0.02 : -0.04 + rnd() * 0.04;
        if (lay) {
          // Flat on the shelf (or on the flat book before it), cover up.
          const g = new THREE.BoxGeometry(sz.h, sz.t, sz.d);
          const pick = it.book ? new THREE.BoxGeometry(sz.h, sz.t + 0.02, sz.d + 0.04) : null;
          const px = x + sz.h / 2, py = y0 + flatStack * sz.t + sz.t / 2;
          g.translate(px, py, zOff);
          pick?.translate(px, py, zOff);
          flatStack++;
          if (!pose[i + 1]?.lay) x += sz.h;
          place(it, g, pick);
          continue;
        }
        const g = new THREE.BoxGeometry(sz.t, sz.h, sz.d);
        const pick = it.book ? new THREE.BoxGeometry(sz.t + 0.012, sz.h + 0.02, sz.d + 0.04) : null;
        if (lean) {
          // Slumped against the run: its foot slides out into the gap that
          // follows and its top rests on the neighbour's top edge.
          const px = x + sz.t + sz.h * Math.sin(lean), py = y0 + sz.t * Math.sin(lean);
          g.translate(-sz.t / 2, sz.h / 2, 0).rotateZ(lean).translate(px, py, zOff);
          pick?.translate(-sz.t / 2, sz.h / 2, 0).rotateZ(lean).translate(px, py, zOff);
          x += sz.t + sz.h * Math.sin(lean);
        } else {
          g.translate(x + sz.t / 2, y0 + sz.h / 2, zOff);
          pick?.translate(x + sz.t / 2, y0 + sz.h / 2, zOff);
          x += sz.t;
        }
        flatStack = 0;
        place(it, g, pick);
      }
    }
  }
  if (geos.length) {
    const merged = mergeGeometries(geos, false)!;
    for (const g of geos) g.dispose();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = "spines";
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.target = "bookshelf";
    group.add(mesh);
    pickables.push(mesh);
  }
  return {
    group,
    pickables,
    count,
    dispose() {
      group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      mat.dispose();
      pickMat.dispose();
    },
  };
}

/** Spine thickness, height and depth in metres from the page count, with a little jitter. */
function spineSize(pages: number | undefined, rnd: () => number): Size {
  const p = pages ?? 300;
  const t = THREE.MathUtils.clamp(0.018 + p * 0.00011, 0.03, 0.085) * (0.9 + rnd() * 0.2);
  const h = 0.2 + rnd() * 0.09;
  const d = 0.13 + rnd() * 0.05;
  return { t, h, d };
}

/** Spine colour all round, paper on the top face where the page block shows. */
function paint(g: THREE.BufferGeometry, spine: THREE.Color, rnd: () => number) {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nrm = g.attributes.normal as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const paper = new THREE.Color("#efe6d2").multiplyScalar(0.92 + rnd() * 0.1);
  for (let i = 0; i < pos.count; i++) {
    const c = nrm.getY(i) > 0.5 ? paper : spine;
    cols.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
}
