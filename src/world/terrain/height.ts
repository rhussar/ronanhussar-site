import { look } from "../look";
import { DOCK, DOCK_PATH_X, PATH_X, dockHeight, onDock, roomById } from "../layout";

/**
 * The island's ground, as a pure height field. No three.js here so the
 * layout, the props, the tests and the camera can all ask the same question:
 * how high is the ground at (x, z)?
 *
 * Shape (metres, Y up, west is the sea):
 *   - The villa sits on a level terrace cut into a hillside: flat at 0 across
 *     the building and its gravel courtyard (X < ~16, |Z| < ~22).
 *   - East of the courtyard the land rises toward the spawn point, so the
 *     arrival is a walk *down* to the villa with the bay beyond it. Further
 *     east and to both sides it climbs into scrubby hills that close the cove.
 *   - West of the sea wall the shore steps down over rock to the water, which
 *     sits at `look.water.level` (about −2.4 m). Under the bay the ground
 *     keeps falling so the water plane always has something beneath it.
 *   - A rocky headland rises to the north-west, and a low far coastline sits
 *     across the bay so the horizon is never an empty line.
 */

/**
 * The detailed island: the fine terrain mesh covers exactly this, and walking
 * stops just inside it. Beyond it the ground is a 10 m-cell backdrop meant to
 * be looked at, not stood on.
 */
export const ISLAND: [number, number, number, number] = [-72, -84, 112, 84];
/** How far inside `ISLAND` a visitor may walk. */
const ISLAND_MARGIN = 4;

/** The terrace's south edge, where the jetty path starts. */
const TERRACE_SOUTH_Z = -14;

function smoothstep(x: number, a: number, b: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/* Small value-noise so the hills and colour bands never read as a grid. */
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x: number, z: number): number {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** 0..1 fractal noise, three octaves. */
export function fbm(x: number, z: number): number {
  return vnoise(x, z) * 0.5 + vnoise(x * 2.1 + 7, z * 2.1 + 3) * 0.3 + vnoise(x * 4.3 + 11, z * 4.3 + 5) * 0.2;
}

/** The level terrace the villa and its courtyard sit on. 1 inside, 0 outside, feathered. */
export function terraceMask(x: number, z: number): number {
  const inX = 1 - smoothstep(x, 15.5, 24);
  const inZ = 1 - smoothstep(Math.abs(z), 21, 30);
  // West of the sea wall the terrace ends abruptly (the shore steps down).
  const west = smoothstep(x, -15.5, -13.2);
  return Math.max(inX * inZ, 0) * west;
}

/**
 * 0 on the path, 1 well off it. Three legs: north–south at PATH_X, west along
 * Z 0 to the door, and the jetty path, which drops south from the terrace's
 * corner along DOCK_PATH_X to the head of the dock. The last is measured to
 * the leg as a segment, so it is continuous at both ends and leaves no seam
 * in the ground it smooths.
 */
export function pathMask(x: number, z: number): number {
  const dNS = Math.abs(x - PATH_X);
  const dEW = x > 13 && x < PATH_X ? Math.abs(z) : 99;
  const zc = Math.max(DOCK.z, Math.min(TERRACE_SOUTH_Z, z));
  const dDock = Math.hypot(x - DOCK_PATH_X, z - zc);
  const d = Math.min(dNS, dEW, dDock);
  return smoothstep(d, 1.3, 2.4);
}

/** The hillside east and to the sides of the terrace, before noise. */
function hillBase(x: number, z: number): number {
  const s = look.terrain.hillScale;
  // Rise east: gentle over the arrival, then steeper into the hills.
  const east = smoothstep(x, 16, 60) * 5.5 + smoothstep(x, 55, 160) * 26;
  // Flanks: the cove's two arms climb to either side of the terrace.
  const flank = smoothstep(Math.abs(z), 22, 90) * 22 * smoothstep(x, -40, 10);
  return (east + flank) * s;
}

/** The rocky headland north-west of the deck (the cove's northern arm meeting the sea). */
function headland(x: number, z: number): number {
  const dx = (x + 70) / 55, dz = (z - 85) / 60;
  const r = Math.sqrt(dx * dx + dz * dz);
  const n = fbm(x * 0.05 + 1, z * 0.05 + 6);
  return Math.max(0, 1 - r * r) * (24 + n * 14);
}

/** A low far coastline across the bay, well inside the fog. */
function farCoast(x: number, z: number): number {
  const band = smoothstep(-x, 260, 420);
  const ridge = 0.5 + 0.5 * Math.sin(z * 0.012 + 1.3) * Math.sin(z * 0.031);
  const n = fbm(x * 0.012 + 4, z * 0.012 + 2);
  return band * (8 + ridge * 22 + n * 26);
}

/** Below-water sea floor: falls away west of the shore so the bay reads deep. */
function seaFloor(x: number): number {
  return -1.6 - smoothstep(-x, 13.5, 60) * 8;
}

/**
 * Ground height at (x, z). The camera, the props and the vegetation all use
 * it, so it must stay cheap and continuous.
 */
export function groundHeight(x: number, z: number): number {
  const terrace = terraceMask(x, z);
  if (terrace >= 0.999) return 0;

  // Noise: broad undulation plus a finer roughness that fades on the path.
  const n = fbm(x * 0.035, z * 0.035) * 2 - 1;
  const rough = (fbm(x * 0.16 + 3, z * 0.16 + 9) - 0.5) * 0.9 * pathMask(x, z);

  let h: number;
  if (x < -13.5) {
    // The shore: from the sea-wall foot, rock steps down into the water.
    const t = smoothstep(-x, 13.5, 30);
    const shore = -0.9 - t * 2.6 + (fbm(x * 0.4, z * 0.4) - 0.5) * 0.8 * t;
    // Further out only the sea floor matters.
    h = shore + (seaFloor(x) - shore) * smoothstep(-x, 26, 40);
  } else {
    const base = hillBase(x, z);
    h = base * (0.78 + 0.22 * n) + rough * smoothstep(base, 0.5, 4);
  }
  h += headland(x, z) + farCoast(x, z);
  // Blend the terrace in: flat at 0 across the building, feathered outward.
  return h * (1 - terrace);
}

/**
 * The built sea terrace: flagstones at 0 on a dry-stone plinth over the
 * shore. The height field underneath it is the rocks, so the camera and the
 * ground test treat its footprint as level ground.
 */
export function onTerrace(x: number, z: number): boolean {
  const [x0, z0, x1, z1] = roomById("deck").bounds;
  return x >= x0 - 0.6 && x <= x1 && z >= z0 - 0.6 && z <= z1 + 0.6;
}

/**
 * Where the camera stands: the ground itself, except on the terrace, whose
 * paving covers the shore, and on the jetty's deck. What keeps the visitor
 * out of the sea elsewhere is `canStand`, not a floor under the camera.
 */
export function walkHeight(x: number, z: number): number {
  if (onTerrace(x, z)) return 0;
  if (onDock(x, z)) return dockHeight(x);
  return groundHeight(x, z);
}

/**
 * The lowest ground a visitor can stand on. A hand's breadth above the water
 * so they stop at the water's edge rather than paddling into it.
 */
export function shoreLevel(): number {
  return look.water.level + 0.3;
}

/**
 * Can a visitor stand at (x, z)? This is the island's edge, and it replaces
 * the rectangle of invisible walls that used to pen them in beside the villa:
 * the sea stops them on every coast, and the detailed mesh's edge stops them
 * before the backdrop. Walls and railings are still segments — this is only
 * the ground. The jetty counts as ground; the water off its edges does not,
 * and the engine reads a step onto it as a fall (see `nearDock`).
 */
export function canStand(x: number, z: number): boolean {
  if (onTerrace(x, z) || onDock(x, z)) return true;
  const [x0, z0, x1, z1] = ISLAND;
  if (x < x0 + ISLAND_MARGIN || x > x1 - ISLAND_MARGIN) return false;
  if (z < z0 + ISLAND_MARGIN || z > z1 - ISLAND_MARGIN) return false;
  return groundHeight(x, z) > shoreLevel();
}
