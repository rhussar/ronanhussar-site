/**
 * The building as data. Metres, Y up, west (−X) is the water and the sun.
 * Everything in the world is generated from this file by `src/world/build/`.
 *
 * The villa is a ring of rooms around an open courtyard, with a sea terrace
 * along the west side (from Ronan's plan of 2026-09-22):
 *
 *   Shell         X −13..+13   ×  Z −14..+14
 *   Reading       X −13..0     ×  Z +7..+14    ceiling 4.2   arcade to the terrace, windows north
 *   Screening     X 0..+13     ×  Z +7..+14    ceiling 4.2   windows north
 *   Living        X −13..−6.5  ×  Z −7..+7     ceiling 5.0   arcade to the terrace
 *   Courtyard     X −6.5..+6.5 ×  Z −7..+7     open          stone table, an olive
 *   Portico       X +6.5..+13  ×  Z −7..+7     ceiling 3.4   the entrance
 *   Athletics     X −13..0     ×  Z −14..−7    ceiling 4.2   arcade to the terrace, windows south
 *   Workshop      X 0..+13     ×  Z −14..−7    ceiling 4.2
 *   Sea terrace   X −24..−13   ×  Z −14..+14   open
 *   Spawn         (+44, 0) facing west; path north–south at X +46, west along Z 0.
 *
 * Every room opens onto the courtyard through a 3 m arch, so the courtyard is
 * the hub; arches through the spine join reading to screening and athletics
 * to the workshop; the whole west side is an arcade onto the terrace, and the
 * portico opens east onto the path.
 */

import type { RoomId } from "@/content/types";

export type Vec2 = [number, number];

export interface Room {
  id: RoomId;
  name: string;
  /** [minX, minZ, maxX, maxZ] */
  bounds: [number, number, number, number];
  ceiling: number;
  /** Exposure the camera eases to in this room. */
  exposure: number;
  /** Wall colour. */
  wall: string;
  floor: string;
  /** Roofed. The courtyard and the terrace are rooms for the HUD but open to the sky. */
  indoor: boolean;
  /** "beams": dark timber beams with a reed layer under the white ceiling. */
  ceilingStyle?: "beams";
  /** "terracotta": square clay tiles in white grout (build/architecture.ts). Plain otherwise. */
  floorStyle?: "terracotta";
  /** Multiplier on the room's ceiling lights; below 1 leaves it to lamps and the sun. */
  lightScale?: number;
}

export interface Wall {
  /** Endpoints on the ground plane. */
  a: Vec2;
  b: Vec2;
  height: number;
  thickness: number;
  /**
   * "glass" walls are transparent and don't cast shadows. "stone" is the
   * dry-stacked exterior; the builder faces it with plaster on the inside.
   */
  material?: "plaster" | "concrete" | "charcoal" | "glass" | "stone";
  /** Which room's ceiling this wall belongs to (for merging). */
  room: RoomId;
}

export interface Opening {
  /** Centre of the opening on the wall line. */
  at: Vec2;
  /** Axis of the wall the opening cuts through. */
  axis: "x" | "z";
  width: number;
  height: number;
  between: [RoomId, RoomId];
  /** Round-topped: a semicircular arch whose apex is `height`, springing at `height - width / 2`. */
  arch?: boolean;
}

/**
 * A window: a hole in a wall from `sill` to `head`, glazed, with a timber
 * frame, a white sill and blue shutters folded open on the outer face. Not
 * walkable, so the collision layer ignores it.
 */
export interface Window {
  /** Centre of the window on the wall line. */
  at: Vec2;
  axis: "x" | "z";
  width: number;
  sill: number;
  head: number;
  /** The room it lights; the shutters go on the far side of the wall from it. */
  room: RoomId;
  shutters?: boolean;
}

/** "app": a work that lives on the workshop computer rather than a wall; nothing is hung for it. */
/** "banner": a cloth hanging from a rod (art/banner.ts). */
/** "lectern": a stone stand with an open book on it (art/lectern.ts); `at` is on the floor, `size` its footprint. */
export type SlotKind = "frame" | "plate" | "plinth" | "screen" | "text" | "leaflet" | "app" | "banner" | "lectern";

export interface Slot {
  id: string;
  room: RoomId;
  kind: SlotKind;
  /** World position of the slot centre (floor level for plinths). */
  at: [number, number, number];
  /** Yaw in degrees: the direction the artwork faces (0 = +Z, 90 = +X). */
  yaw: number;
  /** Size of the surface in metres [w, h]. */
  size: [number, number];
  /** Banners only: the channel it advertises; tapping it opens that channel's card. */
  channel?: string;
  /**
   * Frames only: stands on a table instead of hanging, its top leaning back
   * this many degrees, with a strut behind. `at` is the picture's centre.
   */
  tilt?: number;
}

export interface Prop {
  id: string;
  room: RoomId;
  /** Which builder makes it. */
  shape:
    | "bench"
    | "desk"
    | "table"
    | "workbench"
    | "platform"
    | "bar"
    | "drawer"
    | "bowl"
    | "note"
    | "book"
    | "canister"
    | "glove"
    | "railing"
    | "marker"
    | "line"
    | "partition"
    | "medal"
    | "olive"
    | "planter"
    | "lowwall"
    | "stonewall"
    | "bougainvillea"
    | "bookshelf"
    | "computer"
    | "counter"
    | "island"
    | "wallshelves"
    | "coffeebar"
    | "sofa"
    | "armchair"
    | "coffeetable"
    | "sidetable"
    | "rug"
    | "remote"
    | "channeltable"
    | "windsurf"
    | "ballrack"
    | "barbellrack"
    | "platepegs"
    | "skis"
    | "curvedbar"
    | "barstool"
    | "console"
    | "pithos"
    | "curtains";
  at: [number, number, number];
  yaw?: number;
  /** Free-form per-shape parameters (label text for markers etc.). */
  params?: Record<string, string | number | boolean>;
  /** Discovery ids interact through raycasting; others are decoration. */
  interactive?: boolean;
}

export const EYE_HEIGHT = 1.6;
export const PLAYER_RADIUS = 0.3;
/**
 * Yaw uses three's convention: 0 faces −Z (south), 90 faces −X (west),
 * 180 faces +Z (north), 270 faces +X (east).
 */
export const SPAWN: { at: Vec2; yawDeg: number; pitchDeg: number } = {
  at: [44, 0],
  yawDeg: 90, // facing west (−X), toward the villa and the sun
  pitchDeg: -3,
};
export const DOOR: Vec2 = [13, 0];
export const PATH_X = 46;
export const WALL_T = 0.3;
/** Bookcase depth (build/props.ts). Shelves are `params.width` wide and `params.shelves` tall. */
export const BOOKSHELF_D = 0.34;
/**
 * The workshop desk, in the south-west corner: its back to the south wall,
 * its left end against the spine wall, facing north into the room
 * (build/computer.ts). The south window beside it sits a clear metre east.
 */
export const COMPUTER_AT: [number, number, number] = [WALL_T / 2 + 1.3 + 0.1, 0, -14 + WALL_T / 2 + 0.6];
/**
 * The kitchen along the workshop's back (east) wall (build/kitchen.ts): a
 * counter run wall to wall, centred on the east window with the basin under
 * it and shelves on the wall either side of a `gap` the window's width; and
 * a long island parallel to it, `aisle` out, its stools on the room side
 * facing the kitchen, with a walkway round every side. Metres.
 */
export const KITCHEN = { counterLength: 7 - WALL_T, counterDepth: 0.65, gap: 2.4, aisle: 1.1, islandLength: 4.4, islandWidth: 1.0 };
/**
 * The coffee bar in the workshop's north-west corner (build/kitchen.ts): a
 * short counter against the spine wall from the corner to the arch, with the
 * espresso machine and grinder on it and two shelves of cups over it. Metres.
 */
export const COFFEE = { length: 1.6, depth: 0.6 };
/** The open shelves on the north wall at the kitchen's end, round the corner from the counter (build/kitchen.ts). */
export const WALLSHELVES = { width: 3.6 };
/**
 * The bar along the workshop's north wall, between the courtyard arch and
 * the kitchen (build/bar.ts): a counter on a gentle arc bowing out into the
 * room, from `from`° to `to`° round a `center` 3.5 m beyond the wall face,
 * between radii `inner` and `outer`, `top` high with an `overhang` on the
 * guests' side. Behind it, a walkway 1–1.25 m wide, a straight back counter
 * `back.length` long against the wall with the drinks `rack` over it; the
 * stools stand round the outside on `stools`, facing the wall. Both ends
 * are open to walk behind.
 */
export const BAR = {
  center: [6.9, -7 - WALL_T / 2 + 3.5] as Vec2,
  from: 253.3,
  to: 286.7,
  inner: 5.2,
  outer: 5.75,
  top: 1.07,
  overhang: 0.2,
  back: { depth: 0.45, height: 0.9, length: 3.6 },
  /** The drinks rack on the wall over the back counter: `shelves` oak shelves `length` long, `pitch` apart. */
  rack: { length: 2.4, depth: 0.22, shelves: 3, pitch: 0.4 },
  stools: { radius: 6.3, at: [259.05, 266.35, 273.65, 280.95], seat: 0.76 },
};
/** The back counter's room-space rectangle [x0, z0, x1, z1]: against the north wall, centred on the bar. */
export function barBack(): [number, number, number, number] {
  const wall = -7 - WALL_T / 2, { depth, length } = BAR.back;
  return [BAR.center[0] - length / 2, wall - depth, BAR.center[0] + length / 2, wall];
}
function barBackPolygon(): Vec2[] {
  const [x0, z0, x1, z1] = barBack();
  return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
}
/** Unit vector (x, z) from the bar's centre at arc angle θ (radians): 0 points west, π/2 north, 3π/2 south into the room. */
export function barDir(theta: number): Vec2 {
  return [-Math.cos(theta), Math.sin(theta)];
}
/** The bar counter's footprint: the ring sector as a closed polygon in room coordinates. */
export function barPolygon(): Vec2[] {
  const [cx, cz] = BAR.center;
  const r0 = BAR.inner, r1 = BAR.outer + BAR.overhang * 0.5;
  const a0 = (BAR.from * Math.PI) / 180, a1 = (BAR.to * Math.PI) / 180, n = 12;
  const pts: Vec2[] = [];
  for (let i = 0; i <= n; i++) { const d = barDir(a0 + ((a1 - a0) * i) / n); pts.push([cx + d[0] * r1, cz + d[1] * r1]); }
  for (let i = n; i >= 0; i--) { const d = barDir(a0 + ((a1 - a0) * i) / n); pts.push([cx + d[0] * r0, cz + d[1] * r0]); }
  return pts;
}
/**
 * The portico's channel table (build/channels.ts): wall to wall along the
 * south side, with a tile for each channel in `params.channels` standing on it.
 */
export const CHANNEL_TABLE = { length: 6.5 - WALL_T, depth: 0.6, height: 0.76, tile: 0.42 };
/** Soft-furnishing sizes (build/lounge.ts), used by the screening room's sofa and table. Metres; `chair` is [width, depth]. */
export const LOUNGE = { sofaDepth: 0.95, eastRun: 3.25, southRun: 1.45, chair: [0.8, 0.82] as [number, number], coffeeTable: 0.9, sideTable: 0.45 };
/**
 * The screening room's seating: one sofa facing the big screen across a
 * coffee table, with the remote on the table. `sofaX` and `tableX` are the
 * centres along the room's axis (the screen is on the east wall, x = 13);
 * `remote` is the remote's offset from the table's centre, clear of the
 * things already on it (build/lounge.ts), and its length and width.
 */
export const SCREENING = {
  sofaX: 7.0,
  tableX: 8.8,
  z: 10.5,
  sofaLength: 2.6,
  remote: { dx: -0.1, dz: -0.2, length: 0.18, width: 0.046 },
  /** Where a visitor stands to watch: behind the sofa, the screen filling the view. */
  viewAt: [5.6, 10.5] as [number, number],
};
/**
 * A windsurf board leaning against a wall (build/props.ts): tail on the
 * floor, nose resting on the plaster, deck facing the room. `at` is the
 * centre of its floor footprint, `lean` out from the wall, with the wall on
 * the prop's local −Z side; `yaw` turns local +Z into the room.
 */
export const WINDSURF = { length: 2.45, width: 0.62, lean: 0.7 };
/** The athletics gym wall (build/gym.ts): footprints in metres, [along the wall, out from it]. */
export const GYM = {
  ballRack: { length: 1.5, depth: 0.5 },
  barbellRack: { width: 1.1, depth: 0.25, bars: 5 },
  platePegs: { width: 0.5, depth: 0.3 },
  /** The two pairs of skis on the wall and the boots below; the footprint is the boots', `length` the skis'. */
  skis: { width: 0.5, depth: 0.5, length: 1.7 },
};
/**
 * The living room's furniture (build/lounge.ts): console tables against the
 * two piers of the terrace arcade, each with a lamp and three photos
 * standing on it, and a sitting area in the middle of the room, two linen
 * sofas facing across a round table on a kilim. Metres.
 */
export const LIVING = {
  console: { length: 1.5, depth: 0.42, height: 0.8 },
  /** Centre of each console: against the pier, the piers' mid-point on Z. */
  consoleX: -13 + WALL_T / 2 + 0.21,
  consoleZ: 2.35,
  sofaX: -9.75,
  sofaZ: 2.0,
  sofaLength: 1.9,
};
/** One console's photos: the big one set back in the middle, two smaller in front, turned a little toward the room. */
function tableFrames(side: "south" | "north"): Slot[] {
  const s = side === "south" ? -1 : 1;
  const zc = s * LIVING.consoleZ, top = LIVING.console.height, tilt = 12;
  const cos = Math.cos((tilt * Math.PI) / 180);
  const f = (id: string, dx: number, dz: number, size: [number, number], yaw: number): Slot => ({
    id: `living-table-${side}-${id}`, room: "living", kind: "frame", tilt, yaw, size,
    at: [LIVING.consoleX + dx, top + ((size[1] + 0.08) / 2) * cos + 0.01, zc + dz],
  });
  return [
    f("centre", -0.1, -s * 0.05, [0.34, 0.46], 90),
    f("outer", 0.08, s * 0.24, [0.26, 0.35], 90 + s * 8),
    f("inner", 0.08, -s * 0.42, [0.26, 0.35], 90 + s * 12),
  ];
}
/**
 * The book stand in the portico (art/lectern.ts): a marble block with a V
 * cut into its top, and a large book lying open in the V. The spine runs
 * front to back; each half of the book rises `vee` degrees from it, and the
 * whole top leans `tilt` degrees toward the reader. `spine` is the height
 * of the gutter above the floor at the block's centre. The block is `block`
 * [width, depth]; one page is `page` [width, height]. It stands `wallGap`
 * out from the north wall (block centre to plaster), in front of an arched
 * niche limewashed Aegean blue (`niche` [width, height]), so the cream
 * pages and the pale stone read against colour rather than cream plaster.
 */
export const LECTERN = {
  block: [0.6, 0.46] as [number, number],
  spine: 1.0,
  vee: 14,
  tilt: 15,
  page: [0.5, 0.66] as [number, number],
  wallGap: 0.65,
  niche: [1.7, 2.7] as [number, number],
};

export const rooms: Room[] = [
  { id: "living", name: "Living room", bounds: [-13, -7, -6.5, 7], ceiling: 5.0, exposure: 0.8, wall: "#e9e4dc", floor: "#b9876a", indoor: true, ceilingStyle: "beams", floorStyle: "terracotta", lightScale: 0.45 },
  { id: "courtyard", name: "Courtyard", bounds: [-6.5, -7, 6.5, 7], ceiling: 0, exposure: 1.2, wall: "#f0ebe2", floor: "#cfc8bd", indoor: false },
  { id: "portico", name: "Entry portico", bounds: [6.5, -7, 13, 7], ceiling: 3.4, exposure: 1.0, wall: "#e6e1d8", floor: "#b9876a", indoor: true, ceilingStyle: "beams", floorStyle: "terracotta" },
  { id: "reading", name: "Reading room", bounds: [-13, 7, 0, 14], ceiling: 4.2, exposure: 1.0, wall: "#e4dfd6", floor: "#b9876a", indoor: true, ceilingStyle: "beams", floorStyle: "terracotta" },
  { id: "screening", name: "Screening room", bounds: [0, 7, 13, 14], ceiling: 4.2, exposure: 0.35, wall: "#2b2a2a", floor: "#2a2827", indoor: true, lightScale: 0.35 },
  { id: "athletics", name: "Athletics", bounds: [-13, -14, 0, -7], ceiling: 4.2, exposure: 1.0, wall: "#e6e1d8", floor: "#b9876a", indoor: true, ceilingStyle: "beams", floorStyle: "terracotta" },
  { id: "workshop", name: "Workshop", bounds: [0, -14, 13, -7], ceiling: 4.2, exposure: 1.0, wall: "#e2ddd4", floor: "#b9876a", indoor: true, ceilingStyle: "beams", floorStyle: "terracotta" },
  { id: "deck", name: "Sea terrace", bounds: [-24, -14, -13, 14], ceiling: 0, exposure: 1.25, wall: "#c7b8a0", floor: "#b8b3aa", indoor: false },
  { id: "outside", name: "Outside", bounds: [-60, -60, 60, 60], ceiling: 0, exposure: 1.2, wall: "#c7b8a0", floor: "#d9cdb5", indoor: false },
];

/**
 * The reed pergola over the terrace: only the half nearest the living room's
 * glass, and tall, so most of the terrace is open sky. [x0, z0, x1, z1].
 */
export const PERGOLA: [number, number, number, number] = [-18.5, -7, -13, 7];
/** Underside of the pergola's beams, just below the living room's roof line. */
export const PERGOLA_H = 4.5;
/**
 * The round stone table in the courtyard (the plan's "stone table"): a thick
 * disc on a drum pedestal, with `seats` stone stools spaced evenly round it
 * at `seatRadius`, low enough to step onto. Built in build/architecture.ts.
 */
export const STONE_TABLE = { at: [0, 2.0] as Vec2, radius: 1.5, height: 0.76, seats: 8, seatRadius: 2.15, seatR: 0.22, seatHeight: 0.45 };
/** Where each of the table's stools stands, and the angle it faces the table from. */
export function tableSeats(): Array<{ at: Vec2; angle: number }> {
  const { at, seats, seatRadius } = STONE_TABLE;
  return Array.from({ length: seats }, (_, i) => {
    const angle = (i / seats) * Math.PI * 2 + Math.PI / seats;
    return { at: [at[0] + Math.cos(angle) * seatRadius, at[1] + Math.sin(angle) * seatRadius] as Vec2, angle };
  });
}
/** The terrace parapet: a whitewashed wall, this high, along its west, north and south sides. */
export const PARAPET_H = 0.65;
/**
 * Where the terrace opens onto the land, in the corner by the villa. The rock
 * shelf south of the terrace lies 0.3–1.2 m below the deck and only comes up
 * to meet it in this last stretch, so this is the one place a visitor can walk
 * straight off the terrace and on up the hill.
 */
export const TERRACE_OPENING: [number, number] = [-14.6, -13];

/**
 * Walls are listed as full segments; openings and windows are cut out by the
 * builder (openings by the collision layer too). Perimeter first, then the
 * partitions. A partition between rooms of different height takes the taller
 * one, so the lower roof butts against it and the volumes read as stepped
 * Cycladic cubes.
 */
export const walls: Wall[] = [
  // ── Perimeter ─────────────────────────────────────────────────────────
  // West, the sea side: a whitewashed arcade the whole way, its arches cut
  // from these walls (see `openings`), so the reading, living and athletics
  // rooms open straight onto the terrace between square piers.
  { a: [-13, 7], b: [-13, 14], height: 4.2, thickness: WALL_T, material: "plaster", room: "reading" },
  { a: [-13, -7], b: [-13, 7], height: 5.0, thickness: WALL_T, material: "plaster", room: "living" },
  { a: [-13, -14], b: [-13, -7], height: 4.2, thickness: WALL_T, material: "plaster", room: "athletics" },
  // North (+Z) and south (−Z).
  { a: [-13, 14], b: [0, 14], height: 4.2, thickness: WALL_T, material: "stone", room: "reading" },
  { a: [0, 14], b: [13, 14], height: 4.2, thickness: WALL_T, material: "stone", room: "screening" },
  { a: [-13, -14], b: [0, -14], height: 4.2, thickness: WALL_T, material: "stone", room: "athletics" },
  { a: [0, -14], b: [13, -14], height: 4.2, thickness: WALL_T, material: "stone", room: "workshop" },
  // East, the entrance side, with the door cut at Z 0.
  { a: [13, 7], b: [13, 14], height: 4.2, thickness: WALL_T, material: "stone", room: "screening" },
  { a: [13, -7], b: [13, 7], height: 3.4, thickness: WALL_T, material: "stone", room: "portico" },
  { a: [13, -14], b: [13, -7], height: 4.2, thickness: WALL_T, material: "stone", room: "workshop" },

  // ── Interior ──────────────────────────────────────────────────────────
  // North side of the middle row (Z +7): living / reading, courtyard / reading + screening, portico / screening.
  { a: [-13, 7], b: [-6.5, 7], height: 5.0, thickness: WALL_T, material: "plaster", room: "living" },
  { a: [-6.5, 7], b: [6.5, 7], height: 4.2, thickness: WALL_T, material: "plaster", room: "courtyard" },
  { a: [6.5, 7], b: [13, 7], height: 4.2, thickness: WALL_T, material: "plaster", room: "screening" },
  // South side (Z −7): the same against the athletics room and the workshop.
  { a: [-13, -7], b: [-6.5, -7], height: 5.0, thickness: WALL_T, material: "plaster", room: "living" },
  { a: [-6.5, -7], b: [6.5, -7], height: 4.2, thickness: WALL_T, material: "plaster", room: "courtyard" },
  { a: [6.5, -7], b: [13, -7], height: 4.2, thickness: WALL_T, material: "plaster", room: "workshop" },
  // The spine at X 0 through the north and south rows, each with an arch at Z ±10.5.
  { a: [0, 7], b: [0, 14], height: 4.2, thickness: WALL_T, material: "plaster", room: "reading" },
  { a: [0, -14], b: [0, -7], height: 4.2, thickness: WALL_T, material: "plaster", room: "athletics" },
  // The courtyard's long sides: the living room (west) and the portico (east).
  { a: [-6.5, -7], b: [-6.5, 7], height: 5.0, thickness: WALL_T, material: "plaster", room: "living" },
  { a: [6.5, -7], b: [6.5, 7], height: 3.4, thickness: WALL_T, material: "plaster", room: "portico" },
];

/**
 * Every opening is a round arch 3 m high; doorways are 3 m wide and the
 * arcade's arches 2.6–3 m. The courtyard is the hub: each of the six rooms
 * around it has its own arch onto it; two more through the spine join reading
 * to screening and athletics to the workshop; the portico opens east to the
 * path; and the west side is an arcade onto the terrace, three arches on the
 * living room and two each on the reading and athletics rooms.
 */
export const openings: Opening[] = [
  { at: [13, 0], axis: "z", width: 3, height: 3, between: ["outside", "portico"], arch: true },
  { at: [6.5, 0], axis: "z", width: 3, height: 3, between: ["portico", "courtyard"], arch: true },
  { at: [-6.5, 0], axis: "z", width: 3, height: 3, between: ["courtyard", "living"], arch: true },
  { at: [-13, -4.7], axis: "z", width: 3, height: 3, between: ["living", "deck"], arch: true },
  { at: [-13, 0], axis: "z", width: 3, height: 3, between: ["living", "deck"], arch: true },
  { at: [-13, 4.7], axis: "z", width: 3, height: 3, between: ["living", "deck"], arch: true },
  { at: [-13, 8.9], axis: "z", width: 2.6, height: 3, between: ["reading", "deck"], arch: true },
  { at: [-13, 12.1], axis: "z", width: 2.6, height: 3, between: ["reading", "deck"], arch: true },
  { at: [-13, -8.9], axis: "z", width: 2.6, height: 3, between: ["athletics", "deck"], arch: true },
  { at: [-13, -12.1], axis: "z", width: 2.6, height: 3, between: ["athletics", "deck"], arch: true },
  { at: [-3.25, 7], axis: "x", width: 3, height: 3, between: ["courtyard", "reading"], arch: true },
  { at: [3.25, 7], axis: "x", width: 3, height: 3, between: ["courtyard", "screening"], arch: true },
  { at: [-3.25, -7], axis: "x", width: 3, height: 3, between: ["courtyard", "athletics"], arch: true },
  { at: [3.25, -7], axis: "x", width: 3, height: 3, between: ["courtyard", "workshop"], arch: true },
  { at: [0, 10.5], axis: "z", width: 3, height: 3, between: ["reading", "screening"], arch: true },
  { at: [0, -10.5], axis: "z", width: 3, height: 3, between: ["athletics", "workshop"], arch: true },
];

/**
 * Windows. The reading room and the athletics room look over the sea through
 * their arcades, with a band of tall windows on their outer side
 * (north and south) that takes in the shore and the headland past the ends of
 * the sea wall; the screening room carries the same band along its north wall.
 * The rest are the small shuttered windows of a Cycladic house.
 */
export const windows: Window[] = [
  // Reading room, north.
  { at: [-10, 14], axis: "x", width: 2.6, sill: 0.8, head: 2.8, room: "reading" },
  { at: [-6.5, 14], axis: "x", width: 2.6, sill: 0.8, head: 2.8, room: "reading" },
  { at: [-3, 14], axis: "x", width: 2.6, sill: 0.8, head: 2.8, room: "reading" },
  // Athletics, south: two, leaving piers for the gym wall.
  { at: [-9.5, -14], axis: "x", width: 2.6, sill: 0.8, head: 2.8, room: "athletics" },
  { at: [-3.5, -14], axis: "x", width: 2.6, sill: 0.8, head: 2.8, room: "athletics" },
  // Screening room, north: the same band as the reading room's, mirrored across the spine.
  { at: [3, 14], axis: "x", width: 2.6, sill: 0.8, head: 2.8, room: "screening" },
  { at: [6.5, 14], axis: "x", width: 2.6, sill: 0.8, head: 2.8, room: "screening" },
  { at: [10, 14], axis: "x", width: 2.6, sill: 0.8, head: 2.8, room: "screening" },
  // Living room, onto the courtyard either side of its arch.
  { at: [-6.5, 5], axis: "z", width: 1.8, sill: 0.9, head: 2.4, room: "living" },
  { at: [-6.5, -5], axis: "z", width: 1.8, sill: 0.9, head: 2.4, room: "living" },
  // Portico: onto the courtyard, and either side of the front door.
  { at: [6.5, 4.6], axis: "z", width: 1.8, sill: 0.9, head: 2.4, room: "portico" },
  { at: [6.5, -4.6], axis: "z", width: 1.8, sill: 0.9, head: 2.4, room: "portico" },
  { at: [13, 4.6], axis: "z", width: 1.6, sill: 0.9, head: 2.3, room: "portico" },
  { at: [13, -4.6], axis: "z", width: 1.6, sill: 0.9, head: 2.3, room: "portico" },
  // Workshop: two south, one east up the hill. The west one stands clear of
  // the desk in the corner.
  { at: [5.5, -14], axis: "x", width: 2.4, sill: 0.9, head: 2.4, room: "workshop" },
  { at: [10, -14], axis: "x", width: 2.4, sill: 0.9, head: 2.4, room: "workshop" },
  { at: [13, -10.5], axis: "z", width: 2.4, sill: 0.9, head: 2.4, room: "workshop" },
];

/**
 * The living room's side consoles: two against each of the long north and
 * south walls, lamp-less, each with three photos standing on it. `photos`
 * gives each one's frames west to east, P(ortrait) or L(andscape); the
 * middle one is the big one, set back.
 */
export const SIDE_CONSOLES = [
  { id: "sw", x: -11.0, wall: "south", photos: "LPP" },
  { id: "se", x: -8.5, wall: "south", photos: "LPL" },
  { id: "nw", x: -11.0, wall: "north", photos: "LPP" },
  { id: "ne", x: -8.5, wall: "north", photos: "LPL" },
] as const;
type SideConsole = (typeof SIDE_CONSOLES)[number];
function sideConsoleAt(c: SideConsole) {
  const s = c.wall === "south" ? -1 : 1;
  return { x: c.x, z: s * (7 - WALL_T / 2 - LIVING.console.depth / 2), yaw: c.wall === "south" ? 0 : 180 };
}
/** A side console's photos, `living-side-<id>-1..3` west to east, the outer two turned a little toward the middle. */
function sideFrames(c: SideConsole): Slot[] {
  const { x, z, yaw } = sideConsoleAt(c);
  const tilt = 12, cos = Math.cos((tilt * Math.PI) / 180);
  const top = LIVING.console.height;
  const s = c.wall === "south" ? -1 : 1;
  const spots = [
    { dx: -0.45, out: 0.06, big: false, turn: 10 },
    { dx: 0, out: -0.08, big: true, turn: 0 },
    { dx: 0.45, out: 0.06, big: false, turn: -10 },
  ];
  return spots.map((p, i): Slot => {
    const land = c.photos[i] === "L";
    const size: [number, number] = p.big ? (land ? [0.46, 0.34] : [0.34, 0.46]) : land ? [0.35, 0.26] : [0.26, 0.35];
    return {
      id: `living-side-${c.id}-${i + 1}`, room: "living", kind: "frame", tilt, size,
      yaw: yaw - s * p.turn,
      at: [x + p.dx, top + ((size[1] + 0.08) / 2) * cos + 0.01, z - s * p.out],
    };
  });
}

/**
 * Slots are flat on the walls: the rooms themselves are bare. Yaw is the
 * direction the piece faces (0 → +Z, 90 → +X, 180 → −Z, 270 → −X), and each
 * sits 0.16 m off its wall line, just proud of the plaster.
 */
export const slots: Slot[] = [
  // Living room: photos standing on the consoles, the two in the arcade and
  // the four along the side walls (see `props`). The walls stay bare.
  ...tableFrames("south"),
  ...tableFrames("north"),
  ...SIDE_CONSOLES.flatMap(sideFrames),
  // Screening room: the big screen on the east wall shows the YouTube channel
  // page (art/tv.ts); the rest of the room is bare.
  { id: "screening-screen", room: "screening", kind: "screen", at: [13 - 0.16, 2.0, 10.5], yaw: 270, size: [4.8, 2.7] },
  // Reading room: the bookshelf takes the courtyard wall (see `props`); on the
  // wall shared with the screening room, the Leland coaching banner south of
  // the arch and the Substack banner north of it.
  { id: "reading-leland", room: "reading", kind: "banner", at: [0 - 0.16, 1.75, 8.0], yaw: 270, size: [1.1, 1.6], channel: "leland" },
  { id: "reading-substack", room: "reading", kind: "banner", at: [0 - 0.16, 1.75, 13.0], yaw: 270, size: [1.1, 1.6], channel: "substack" },
  // Portico: the book on its stone stand in front of the north wall, open
  // toward the room, and the catalogue by the door (the channels are tiles
  // on the table along the south wall, the `portico-channels` prop).
  { id: "portico-lectern", room: "portico", kind: "lectern", at: [9.75, 0, 7 - WALL_T / 2 - LECTERN.wallGap], yaw: 180, size: LECTERN.block },
  { id: "portico-catalogue", room: "portico", kind: "leaflet", at: [13 - 0.16, 1.3, -2.0], yaw: 270, size: [0.35, 0.5] },
  // Workshop: the three projects are apps on the computer (the `workshop-computer`
  // prop between the south windows).
  { id: "workshop-app-1", room: "workshop", kind: "app", at: [COMPUTER_AT[0], 1.2, COMPUTER_AT[2]], yaw: 0, size: [0.6, 0.4] },
  { id: "workshop-app-2", room: "workshop", kind: "app", at: [COMPUTER_AT[0], 1.2, COMPUTER_AT[2]], yaw: 0, size: [0.6, 0.4] },
  { id: "workshop-app-3", room: "workshop", kind: "app", at: [COMPUTER_AT[0], 1.2, COMPUTER_AT[2]], yaw: 0, size: [0.6, 0.4] },
  // Athletics: the windsurfing photos on the courtyard wall, unlabelled, with the two boards
  // leaning between them (see `props`), the gym wall on the piers between the
  // south windows (see `props`).
  { id: "athletics-windsurf-1", room: "athletics", kind: "frame", at: [-11.55, 1.7, -7 - 0.16], yaw: 180, size: [1.45, 1.0] },
  { id: "athletics-windsurf-2", room: "athletics", kind: "frame", at: [-8.45, 1.7, -7 - 0.16], yaw: 180, size: [1.45, 1.0] },
  // The signature: on the back of the open front door, between its battens,
  // facing the porch bench (see the door leaves in build/architecture.ts).
  { id: "door-signature", room: "outside", kind: "text", at: [14.36, 1.5, 1.895], yaw: 330, size: [0.7, 0.5] },
];

/**
 * The rooms are bare, so the discoveries sit on window sills and floors.
 * `at[1]` for a sill object is the sill height of its window.
 */
export const props: Prop[] = [
  // Living room: two linen sofas facing across a round table in the middle
  // of the room; consoles with lamps and photos against the arcade piers
  // (lamps at the outer ends); linen curtains drawn to the sides of the
  // three arches; pithoi in the corners.
  { id: "living-sofa-south", room: "living", shape: "sofa", at: [LIVING.sofaX, 0, -LIVING.sofaZ], yaw: 0, params: { length: LIVING.sofaLength, arm: "both", pillows: "3,0", fabric: "#e4dccd", throw: true } },
  { id: "living-sofa-north", room: "living", shape: "sofa", at: [LIVING.sofaX, 0, LIVING.sofaZ], yaw: 180, params: { length: LIVING.sofaLength, arm: "both", pillows: "4,3", fabric: "#e4dccd" } },
  { id: "living-table", room: "living", shape: "coffeetable", at: [LIVING.sofaX, 0, 0] },
  { id: "living-console-south", room: "living", shape: "console", at: [LIVING.consoleX, 0, -LIVING.consoleZ], yaw: 90, params: { lamp: 1 } },
  { id: "living-console-north", room: "living", shape: "console", at: [LIVING.consoleX, 0, LIVING.consoleZ], yaw: 90, params: { lamp: -1 } },
  // Two more consoles along each side wall, without lamps, for more photos.
  ...SIDE_CONSOLES.map((c) => {
    const { x, z, yaw } = sideConsoleAt(c);
    return { id: `living-console-${c.id}`, room: "living" as RoomId, shape: "console" as Prop["shape"], at: [x, 0, z] as [number, number, number], yaw, params: { lamp: 0 } };
  }),
  ...[-4.7, 0, 4.7].map((z, i) => ({
    id: `living-curtains-${i + 1}`, room: "living" as RoomId, shape: "curtains" as Prop["shape"],
    at: [-13 + WALL_T / 2, 0, z] as [number, number, number], yaw: 90, params: { width: 3 },
  })),
  ...([[-7.05, -6.45, 0.95], [-7.05, 6.45, 0.8], [-12.45, -6.5, 0.8], [-12.45, 6.5, 0.95]] as const).map(([x, z, h], i) => ({
    id: `living-pithos-${i + 1}`, room: "living" as RoomId, shape: "pithos" as Prop["shape"], at: [x, 0, z] as [number, number, number], yaw: i * 70, params: { height: h },
  })),
  // Portico: a terracotta pithos with a young olive in it in each of the
  // north corners, either side of the book stand. Far enough off both walls
  // (0.6 m, 0.5 m) that the canopy clears the plaster; square to the room so
  // its shallow side faces the wall, one turned round so the pair differ.
  ...[-1, 1].map((side) => ({
    id: `portico-pithos-${side < 0 ? "west" : "east"}`, room: "portico" as RoomId, shape: "pithos" as Prop["shape"],
    at: [9.75 + side * (3.25 - WALL_T / 2 - 0.62), 0, 7 - WALL_T / 2 - 0.5] as [number, number, number],
    yaw: side < 0 ? 0 : 180, params: { height: 0.88, olive: true },
  })),
  // Portico: the channel table along the south wall, a tile per channel; tapping one opens its label.
  { id: "portico-channels", room: "portico", shape: "channeltable", at: [9.75, 0, -7 + WALL_T / 2 + CHANNEL_TABLE.depth / 2], yaw: 0, interactive: true, params: { channels: "youtube,instagram,x,linkedin,github,calendar" } },
  // Portico: the glove on the sill of the south window by the door.
  { id: "portico-glove", room: "portico", shape: "glove", at: [12.8, 0.9, -4.6], yaw: 20, interactive: true },
  // Workshop: the note and the guest book on the two south sills.
  { id: "workshop-note", room: "workshop", shape: "note", at: [5.5, 0.9, -13.8], yaw: 12, interactive: true },
  { id: "workshop-guest-book", room: "workshop", shape: "book", at: [10.0, 0.9, -13.8], yaw: -8, interactive: true },
  // Workshop: the stone desk and computer in the south-west corner. Tapping it opens the desktop overlay.
  { id: "workshop-computer", room: "workshop", shape: "computer", at: COMPUTER_AT, yaw: 0, interactive: true, params: { opens: "computer" } },
  // Workshop: the kitchen along the back (east) wall. The counter runs wall
  // to wall facing west, centred on the window; the island stands parallel
  // to it across an aisle, hob at the south end, stools on the west side
  // facing the kitchen.
  { id: "kitchen-counter", room: "workshop", shape: "counter", at: [13 - WALL_T / 2 - KITCHEN.counterDepth / 2, 0, -10.5], yaw: 270 },
  { id: "kitchen-island", room: "workshop", shape: "island", at: [13 - WALL_T / 2 - KITCHEN.counterDepth - KITCHEN.aisle - KITCHEN.islandWidth / 2, 0, -10.5], yaw: 270 },
  // Workshop: the coffee bar against the spine wall in the north-west corner,
  // from the corner to the arch into the athletics room, facing east.
  { id: "coffee-bar", room: "workshop", shape: "coffeebar", at: [0 + WALL_T / 2 + COFFEE.depth / 2, 0, -7 - WALL_T / 2 - COFFEE.length / 2], yaw: 90 },
  // The open shelves on the north wall, from the kitchen's corner west.
  { id: "kitchen-wallshelves", room: "workshop", shape: "wallshelves", at: [13 - WALL_T / 2 - 0.25 - WALLSHELVES.width / 2, 0, -7 - WALL_T / 2], yaw: 180 },
  // Workshop: the bar along the north wall (see `BAR`), anchored at the
  // wall face under its centre; stools round the outside of its curve,
  // each turned to face it.
  { id: "bar-counter", room: "workshop", shape: "curvedbar", at: [BAR.center[0], 0, barBack()[3]], yaw: 0 },
  ...BAR.stools.at.map((deg, i) => {
    const t = (deg * Math.PI) / 180, [dx, dz] = barDir(t);
    return {
      id: `bar-stool-${i + 1}`, room: "workshop" as RoomId, shape: "barstool" as Prop["shape"],
      at: [BAR.center[0] + dx * BAR.stools.radius, 0, BAR.center[1] + dz * BAR.stools.radius] as [number, number, number],
      yaw: (Math.atan2(-dx, -dz) * 180) / Math.PI,
    };
  }),
  // A Greek oriental rug in every room (build/rug.ts). Width is local X,
  // depth local Z, fringe on the short ends; they are flat, so nothing
  // collides with them.
  // Portico: a runner across the room in front of the book stand, where the
  // reader stands; its north edge stops short of the stone.
  { id: "rug-portico", room: "portico", shape: "rug", at: [9.75, 0, 4.4], yaw: 90, params: { width: 2.6, depth: 5.0, palette: "indigo" } },
  // Living room: under the round table, both sofas' front feet on it.
  { id: "rug-living", room: "living", shape: "rug", at: [LIVING.sofaX, 0, 0], params: { width: 2.6, depth: 3.6, palette: "ivory" } },
  // Reading room: in front of the bookcase.
  { id: "rug-reading", room: "reading", shape: "rug", at: [-7.0, 0, 10.7], yaw: 90, params: { width: 3.4, depth: 5.0, palette: "crimson" } },
  // Screening room: under the coffee table, the sofa's front feet on it.
  { id: "rug-screening", room: "screening", shape: "rug", at: [8.3, 0, SCREENING.z], params: { width: 3.2, depth: 3.6, palette: "night" } },
  // Workshop: under the stone desk and its chair, clear of the spine wall.
  { id: "rug-workshop", room: "workshop", shape: "rug", at: [COMPUTER_AT[0] + 0.1, 0, -12.6], params: { width: 2.8, depth: 2.4, palette: "rust" } },
  // Athletics: a mat in the open floor before the gym wall.
  { id: "rug-athletics", room: "athletics", shape: "rug", at: [-6.5, 0, -10.6], yaw: 90, params: { width: 2.6, depth: 4.4, palette: "sage" } },
  // Reading room: the bookcase against the courtyard wall, filled from
  // `site.books` by build/books.ts (each spine is its own pick target), and
  // the paperback on the middle north sill.
  { id: "reading-bookshelf", room: "reading", shape: "bookshelf", at: [-8.8, 0, 7 + WALL_T / 2 + BOOKSHELF_D / 2], yaw: 0, params: { width: 5.6, shelves: 6 } },
  { id: "reading-paperback", room: "reading", shape: "book", at: [-6.3, 0.8, 13.8], yaw: 25, interactive: true },
  // Screening room: the canister on the floor below the screen, and the
  // sofa facing the screen across a coffee table with the remote on it.
  // Tapping the remote opens it (the `opens: "remote"` param); its play
  // button starts the latest video on the screen.
  { id: "screening-canister", room: "screening", shape: "canister", at: [12.2, 0.0, 10.5], interactive: true },
  { id: "screening-sofa", room: "screening", shape: "sofa", at: [SCREENING.sofaX, 0, SCREENING.z], yaw: 90, params: { length: SCREENING.sofaLength, arm: "both", pillows: "3,0", throw: true } },
  { id: "screening-table", room: "screening", shape: "coffeetable", at: [SCREENING.tableX, 0, SCREENING.z] },
  { id: "screening-remote", room: "screening", shape: "remote", at: [SCREENING.tableX + SCREENING.remote.dx, 0.4, SCREENING.z + SCREENING.remote.dz], yaw: 112, interactive: true, params: { opens: "remote" } },
  // Athletics: the medal propped on a south sill, the chalk bowl on the floor in the corner by the glass.
  { id: "athletics-medal", room: "athletics", shape: "medal", at: [-9.5, 0.8, -13.5], interactive: true },
  { id: "athletics-chalk-bowl", room: "athletics", shape: "bowl", at: [-12.4, 0.0, -13.4], interactive: true },
  // Athletics: the gym wall. Bars standing on end in the middle of the south
  // wall with plates hung either side, a rack of basketballs against the
  // spine south of its arch, and two pairs of skis hung upright on the wall
  // north of it, the boots below.
  { id: "athletics-barbells", room: "athletics", shape: "barbellrack", at: [-6.5, 0, -14 + WALL_T / 2 + GYM.barbellRack.depth / 2], yaw: 0 },
  ...([[-7.6, "0|12|344"], [-5.4, "1|02|43"]] as const).map(([x, stack], i) => ({
    id: `athletics-plates-${i + 1}`, room: "athletics" as RoomId, shape: "platepegs" as Prop["shape"],
    at: [x, 0, -14 + WALL_T / 2 + GYM.platePegs.depth / 2] as [number, number, number], yaw: 0, params: { stack },
  })),
  { id: "athletics-skis", room: "athletics", shape: "skis", at: [0 - WALL_T / 2 - GYM.skis.depth / 2, 0, -8.1], yaw: 270 },
  { id: "athletics-ballrack", room: "athletics", shape: "ballrack", at: [0 - WALL_T / 2 - GYM.ballRack.depth / 2, 0, -13.0], yaw: 270 },
  // Athletics: two windsurf boards leaning on the courtyard wall, one between
  // the photos and one between the second photo and the arch.
  // The wall's inner face is Z −7.15; the footprint centre sits half a lean out.
  { id: "athletics-board-1", room: "athletics", shape: "windsurf", at: [-10.2, 0, -7 - WALL_T / 2 - WINDSURF.lean / 2], yaw: 180, params: { hull: "#d9432c", deck: "#f1ece2", pad: "#2a2a2c" } },
  { id: "athletics-board-2", room: "athletics", shape: "windsurf", at: [-7.15, 0, -7 - WALL_T / 2 - WINDSURF.lean / 2], yaw: 180, params: { hull: "#f1ece2", deck: "#2d5c98", pad: "#2a2a2c" } },
  // Courtyard: the old olive in a round dry-stone planter, south of the stone table.
  { id: "courtyard-planter", room: "courtyard", shape: "planter", at: [0, 0, -3.8], params: { radius: 1.2 } },
  { id: "courtyard-olive", room: "courtyard", shape: "olive", at: [0, 0.7, -3.8], yaw: 60, params: { scale: 1.0 } },
  // Bougainvillea: one spills over the porch roof at its north-east pier, one
  // climbs the pergola post nearest the living room. `at[1]` is the top of the
  // slab or beam it sits on; `drop` is how far the stem falls to the ground.
  { id: "bougainvillea-porch", room: "outside", shape: "bougainvillea", at: [16.15, 3.9, 3.45], yaw: 90, params: { length: 3.2, drop: 3.9, seed: 4 } },
  { id: "bougainvillea-pergola", room: "deck", shape: "bougainvillea", at: [-13.6, PERGOLA_H + 0.4, 5.6], yaw: 0, params: { length: 3.0, offset: -1.6, drop: PERGOLA_H + 0.4, seed: 9 } },
  // Outside: two dry-stone planters with old olives flank the path to the
  // door; low white walls run out from the façade corners; stone retaining
  // walls hold the hillside back at the terrace edges. Ground-level props out
  // here sit on the terrain (see `GROUNDED` in build/props.ts).
  { id: "planter-n", room: "outside", shape: "planter", at: [19.5, 0, 6.5], params: { radius: 1.7 } },
  { id: "planter-s", room: "outside", shape: "planter", at: [19.5, 0, -6.5], params: { radius: 1.7 } },
  { id: "olive-n", room: "outside", shape: "olive", at: [19.5, 0.7, 6.5], yaw: 35, params: { scale: 1.1 } },
  { id: "olive-s", room: "outside", shape: "olive", at: [19.5, 0.7, -6.5], yaw: 210, params: { scale: 0.95 } },
  { id: "olive-deck", room: "outside", shape: "olive", at: [-9, 0, 21.5], yaw: 120, params: { scale: 1.0 } },
  { id: "olive-reading", room: "outside", shape: "olive", at: [-4, 0, -21.5], yaw: 300, params: { scale: 0.9 } },
  { id: "lowwall-n", room: "outside", shape: "lowwall", at: [18, 0, 14.7], yaw: 0, params: { length: 10, height: 0.9 } },
  { id: "lowwall-s", room: "outside", shape: "lowwall", at: [18, 0, -14.7], yaw: 0, params: { length: 10, height: 0.9 } },
  { id: "terrace-wall-n", room: "outside", shape: "stonewall", at: [0, 0, 22.2], yaw: 0, params: { length: 30, height: 1.1 } },
  { id: "terrace-wall-s", room: "outside", shape: "stonewall", at: [1.75, 0, -22.2], yaw: 0, params: { length: 26.5, height: 1.1 } },
  { id: "terrace-wall-e", room: "outside", shape: "stonewall", at: [23.5, 0, 12.5], yaw: 90, params: { length: 17, height: 0.7 } },
  { id: "terrace-wall-e2", room: "outside", shape: "stonewall", at: [23.5, 0, -12.5], yaw: 90, params: { length: 17, height: 0.7 } },
];

/** Arrival spline control points (ground plane), spawn → door. */
export const ARRIVAL_PATH: Vec2[] = [
  [44, 0],
  [38, 0.3],
  [30, 0.2],
  [22, 0],
  [16.5, 0],
  [14.2, 0],
];

/** Room containment test on the ground plane. */
export function roomAt(x: number, z: number): RoomId {
  for (const r of rooms) {
    if (r.id === "outside") continue;
    const [x0, z0, x1, z1] = r.bounds;
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return r.id;
  }
  return "outside";
}

export function roomById(id: RoomId): Room {
  return rooms.find((r) => r.id === id)!;
}

export function slotById(id: string): Slot | undefined {
  return slots.find((s) => s.id === id);
}

export function propById(id: string): Prop | undefined {
  return props.find((p) => p.id === id);
}

/** A 2D segment used by collision and A*. */
export interface Segment {
  a: Vec2;
  b: Vec2;
  /**
   * Top of the obstacle, metres above the terrace. Absent means full height:
   * a wall, a sea-wall, the world's edge — nothing clears those. A number is
   * a garden wall a visitor can jump over once their feet are above it.
   */
  height?: number;
}

/** The four sides of a yawed rectangle, as segments. */
/** A regular polygon of `n` sides round (cx, cz), sized to contain the circle of radius r. */
function ringSegments(cx: number, cz: number, r: number, n: number, height?: number): Segment[] {
  const R = r / Math.cos(Math.PI / n);
  const pts: Vec2[] = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + Math.PI / n;
    return [cx + Math.cos(a) * R, cz + Math.sin(a) * R];
  });
  return pts.map((a, i) => ({ a, b: pts[(i + 1) % n]!, ...(height !== undefined ? { height } : {}) }));
}

function rectSegments(cx: number, cz: number, w: number, d: number, yawDeg = 0, height?: number): Segment[] {
  const yaw = (yawDeg * Math.PI) / 180;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const local: Vec2[] = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  const corners: Vec2[] = local.map(([lx, lz]) => [cx + lx * c - lz * s, cz + lx * s + lz * c]);
  const out: Segment[] = [];
  for (let i = 0; i < 4; i++) out.push({ a: corners[i]!, b: corners[(i + 1) % 4]!, ...(height !== undefined ? { height } : {}) });
  return out;
}

/**
 * Collision segments: every wall, minus its openings, plus the solid props
 * that a visitor should not walk through. Pure; unit-tested.
 */
export function collisionSegments(): Segment[] {
  const out: Segment[] = [];
  for (const w of walls) {
    const axis: "x" | "z" = w.a[0] === w.b[0] ? "z" : "x";
    // Split the wall around openings that lie on it.
    const cuts = openings
      .filter((o) => {
        if (o.axis !== axis) return false;
        if (axis === "z") return o.at[0] === w.a[0] && o.at[1] > Math.min(w.a[1], w.b[1]) && o.at[1] < Math.max(w.a[1], w.b[1]);
        return o.at[1] === w.a[1] && o.at[0] > Math.min(w.a[0], w.b[0]) && o.at[0] < Math.max(w.a[0], w.b[0]);
      })
      .map((o) => [axis === "z" ? o.at[1] : o.at[0], o.width / 2] as const)
      .sort((p, q) => p[0] - q[0]);
    const lo = axis === "z" ? Math.min(w.a[1], w.b[1]) : Math.min(w.a[0], w.b[0]);
    const hi = axis === "z" ? Math.max(w.a[1], w.b[1]) : Math.max(w.a[0], w.b[0]);
    let cursor = lo;
    const cutList = cuts.map(([c, half]) => [c - half, c + half] as const);
    for (const [c0, c1] of cutList) {
      if (c0 > cursor) out.push(seg(axis, w, cursor, c0));
      cursor = Math.max(cursor, c1);
    }
    if (cursor < hi) out.push(seg(axis, w, cursor, hi));
  }
  // The built-in stonework: the courtyard table (an octagon round the disc) and its stools (low enough to step onto).
  out.push(...ringSegments(STONE_TABLE.at[0], STONE_TABLE.at[1], STONE_TABLE.radius, 8, STONE_TABLE.height));
  for (const seat of tableSeats()) out.push(...rectSegments(seat.at[0], seat.at[1], STONE_TABLE.seatR * 2, STONE_TABLE.seatR * 2, 0, STONE_TABLE.seatHeight));
  // The bar's curved counter and the back counter against the wall.
  for (const bar of [barPolygon(), barBackPolygon()]) out.push(...bar.map((a, i) => ({ a, b: bar[(i + 1) % bar.length]! })));
  // Solid props: footprints as boxes.
  for (const p of props) {
    const fp = propFootprint(p);
    if (!fp) continue;
    out.push(...rectSegments(p.at[0], p.at[2], fp[0], fp[1], p.yaw ?? 0, propBarrierHeight(p)));
  }
  // The terrace parapet: low enough to jump onto or over. Its south side
  // stops at TERRACE_OPENING, the way down onto the hillside. West of it is
  // the water, and `canStand` still keeps a visitor out of that.
  const [tx0, tz0, tx1, tz1] = roomById("deck").bounds;
  const ph = PARAPET_H + 0.06;
  out.push({ a: [tx0, tz0], b: [tx0, tz1], height: ph }, { a: [tx0, tz1], b: [tx1, tz1], height: ph });
  out.push({ a: [tx0, tz0], b: [TERRACE_OPENING[0], tz0], height: ph });
  if (TERRACE_OPENING[1] < tx1) out.push({ a: [TERRACE_OPENING[1], tz0], b: [tx1, tz0], height: ph });
  // The sea wall: dry stone, two runs either side of the terrace, and the one
  // thing between the gravel and the rocks. The island's own coastline holds
  // the visitor everywhere else (see `canStand` in terrain/height.ts). The
  // south run stops at the jetty; between it and the terrace the ledge is
  // open, and the jetty path runs down it.
  out.push({ a: [tx1, tz1], b: [tx1, 40], height: SEA_WALL_TOP }, { a: [tx1, -40], b: [tx1, DOCK_GAP[0]], height: SEA_WALL_TOP });
  return out;
}

/** The sea wall's cap, metres above the terrace; a visitor can jump onto it. */
export const SEA_WALL_TOP = 0.9;
/** The sea wall's footprint either side of the terrace: [x0, z0, x1, z1]. */
export function seaWallRuns(): Array<[number, number, number, number]> {
  const [, , tx1, tz1] = roomById("deck").bounds;
  return [[tx1 - 1.2, tz1, tx1, 40], [tx1 - 1.2, -40, tx1, DOCK_GAP[0]]];
}

/** True when (x, z) lies inside the yawed rectangle. */
function inRect(x: number, z: number, cx: number, cz: number, w: number, d: number, yawDeg = 0): boolean {
  const yaw = (yawDeg * Math.PI) / 180;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const dx = x - cx, dz = z - cz;
  const lx = dx * c + dz * s, lz = -dx * s + dz * c;
  return Math.abs(lx) <= w / 2 && Math.abs(lz) <= d / 2;
}

/**
 * The top of whatever low thing stands at (x, z) — a garden wall, the
 * parapet, the sea wall, the stone table, a planter — as an absolute height,
 * or -Infinity on open ground. A visitor who jumps onto one stands on it.
 * Grounded props take their base from the terrain like the builder does.
 */
export function standTop(x: number, z: number, ground: (x: number, z: number) => number): number {
  let top = -Infinity;
  if (Math.hypot(x - STONE_TABLE.at[0], z - STONE_TABLE.at[1]) <= STONE_TABLE.radius) top = Math.max(top, STONE_TABLE.height);
  for (const seat of tableSeats()) {
    if (inRect(x, z, seat.at[0], seat.at[1], STONE_TABLE.seatR * 2, STONE_TABLE.seatR * 2)) top = Math.max(top, STONE_TABLE.seatHeight);
  }
  for (const p of props) {
    const fp = propFootprint(p);
    const h = propBarrierHeight(p);
    if (!fp || h === undefined) continue;
    if (inRect(x, z, p.at[0], p.at[2], fp[0], fp[1], p.yaw ?? 0)) top = Math.max(top, ground(p.at[0], p.at[2]) + h);
  }
  const [tx0, tz0, tx1, tz1] = roomById("deck").bounds;
  const t = 0.15, ph = PARAPET_H + 0.06;
  const onParapet =
    (x >= tx0 - t && x <= tx0 + t && z >= tz0 - t && z <= tz1 + t) ||
    (z >= tz1 - t && z <= tz1 + t && x >= tx0 - t && x <= tx1) ||
    (z >= tz0 - t && z <= tz0 + t && x >= tx0 - t && x <= TERRACE_OPENING[0]) ||
    (z >= tz0 - t && z <= tz0 + t && x >= TERRACE_OPENING[1] && x <= tx1);
  if (onParapet) top = Math.max(top, ph);
  for (const [x0, z0, x1, z1] of seaWallRuns()) {
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1) top = Math.max(top, SEA_WALL_TOP);
  }
  return top;
}

function seg(axis: "x" | "z", w: Wall, from: number, to: number): Segment {
  return axis === "z"
    ? { a: [w.a[0], from], b: [w.a[0], to] }
    : { a: [from, w.a[1]], b: [to, w.a[1]] };
}

/** Footprint [width (local X), depth (local Z)] for props that block walking. */
export function propFootprint(p: Prop): [number, number] | null {
  switch (p.shape) {
    case "desk": return [2.4, 0.8];
    case "table": return [2.0, 1.0];
    case "workbench": return [3.0, 1.0];
    case "platform": return [3.0, 3.0];
    case "bench": return [1.8, 0.5];
    case "partition": return [4.0, 0.2];
    case "drawer": return [1.0, 0.5];
    case "bowl": return [0.5, 0.5];
    case "marker": return [0.3, 0.3];
    case "olive": return [0.5, 0.5];
    case "planter": { const r = Number(p.params?.radius ?? 1.5) * 2; return [r, r]; }
    case "lowwall": return [Number(p.params?.length ?? 8), 0.3];
    case "stonewall": return [Number(p.params?.length ?? 8), 0.6];
    case "bookshelf": return [Number(p.params?.width ?? 3), BOOKSHELF_D];
    case "computer": return [2.6, 1.9]; // the desk and the chair in front of it
    case "counter": return [KITCHEN.counterLength, KITCHEN.counterDepth];
    case "island": return [KITCHEN.islandLength, KITCHEN.islandWidth];
    case "coffeebar": return [COFFEE.length, COFFEE.depth];
    case "sofa": return [Number(p.params?.length ?? 2.2), LOUNGE.sofaDepth];
    case "armchair": return LOUNGE.chair;
    case "coffeetable": return [LOUNGE.coffeeTable, LOUNGE.coffeeTable];
    case "sidetable": return [LOUNGE.sideTable, LOUNGE.sideTable];
    case "channeltable": return [CHANNEL_TABLE.length, CHANNEL_TABLE.depth];
    case "windsurf": return [WINDSURF.width, WINDSURF.lean];
    case "ballrack": return [GYM.ballRack.length, GYM.ballRack.depth];
    case "barbellrack": return [GYM.barbellRack.width, GYM.barbellRack.depth];
    case "platepegs": return [GYM.platePegs.width, GYM.platePegs.depth];
    case "skis": return [GYM.skis.width, GYM.skis.depth];
    case "barstool": return [0.42, 0.42];
    case "console": return [LIVING.console.length, LIVING.console.depth];
    case "pithos": { const d = Number(p.params?.height ?? 0.9) * 0.68; return [d, d]; }
    default: return null;
  }
}

/**
 * How high a prop stands, for the props low enough to jump. Everything else
 * is left full height: the parapet and the sea-wall are the only things
 * between the visitor and a long drop, so they stay uncrossable.
 */
export function propBarrierHeight(p: Prop): number | undefined {
  switch (p.shape) {
    case "lowwall": return Number(p.params?.height ?? 0.9) + 0.06; // plus its cap
    case "stonewall": return Number(p.params?.height ?? 1);
    case "planter": return 0.7;
    default: return undefined;
  }
}

/** Footprints of the slots that stand on the floor (for collision): plinths and the lectern. */
export function slotFootprint(s: Slot): [number, number] | null {
  if (s.kind === "plinth" || s.kind === "lectern") return [s.size[0], s.size[1]];
  return null;
}

/** All collision segments including plinths. Cached by the engine. */
export function allCollisionSegments(): Segment[] {
  const out = collisionSegments();
  for (const s of slots) {
    const fp = slotFootprint(s);
    if (!fp) continue;
    out.push(...rectSegments(s.at[0], s.at[2], fp[0], fp[1], s.yaw));
  }
  return out;
}

/**
 * Closed footprints (props, plinths, the built-in stonework) as polygons. The
 * nav grid blocks the inside of these, not just a band around their edges.
 */
export function collisionPolygons(): Vec2[][] {
  const out: Vec2[][] = [];
  const rect = (cx: number, cz: number, w: number, d: number, yawDeg = 0): Vec2[] => rectSegments(cx, cz, w, d, yawDeg).map((s) => s.a);
  out.push(ringSegments(STONE_TABLE.at[0], STONE_TABLE.at[1], STONE_TABLE.radius, 8).map((s) => s.a));
  for (const seat of tableSeats()) out.push(rect(seat.at[0], seat.at[1], STONE_TABLE.seatR * 2, STONE_TABLE.seatR * 2));
  out.push(barPolygon(), barBackPolygon());
  for (const p of props) {
    const fp = propFootprint(p);
    if (fp) out.push(rect(p.at[0], p.at[2], fp[0], fp[1], p.yaw ?? 0));
  }
  for (const s of slots) {
    const fp = slotFootprint(s);
    if (fp) out.push(rect(s.at[0], s.at[2], fp[0], fp[1], s.yaw));
  }
  return out;
}

/**
 * The jetty: greyed timber on posts, running west from the break in the sea
 * wall beside the south terrace wall and out over the bay. `z` is its centre
 * line. From the gravel at `x0` the deck ramps down to `deckY` by `flatFromX`,
 * then runs level to `x1`. There is no rail: a visitor who walks off the side
 * or the end falls in, floats for `floatSeconds`, and is put back at `start`
 * facing `startYaw` (three's convention, 90 = west, out along the jetty).
 */
export const DOCK = {
  z: -24.2,
  x0: -13.3,
  x1: -44,
  width: 2.4,
  deckY: -0.8,
  flatFromX: -17.3,
  start: [-12.4, -24.2] as Vec2,
  startYaw: 90,
  floatSeconds: 3.5,
};
/**
 * The jetty path: a gravel ledge between the sea wall and the drop, running
 * south from the terrace's corner opening to the head of the jetty. This is
 * its centre line; `pathMask` in terrain/height.ts wears it into the ground.
 */
export const DOCK_PATH_X = -13.65;
/**
 * The break in the sea wall at the jetty: its south run ends at `DOCK_GAP[0]`,
 * and from there north to the terrace the ledge is open ground.
 */
export const DOCK_GAP: [number, number] = [DOCK.z - DOCK.width / 2 - 0.5, DOCK.z + DOCK.width / 2 + 0.5];
/**
 * The sailboat moored along the south side of the jetty's end. `at` is the
 * hull's centre on the water; the bow points west, swung a few degrees off.
 */
export const BOAT = { at: [-41.5, -27.7] as Vec2, yawDeg: 4, length: 6.4, beam: 2.2 };

/** On the jetty's deck (its ramp included). */
export function onDock(x: number, z: number): boolean {
  return x <= DOCK.x0 && x >= DOCK.x1 && Math.abs(z - DOCK.z) <= DOCK.width / 2;
}

/** Deck height along the jetty: the ramp from the gravel, then level. */
export function dockHeight(x: number): number {
  const { x0, flatFromX, deckY } = DOCK;
  if (x <= flatFromX) return deckY;
  if (x >= x0) return 0;
  return deckY * ((x0 - x) / (x0 - flatFromX));
}

/**
 * The water a visitor can step into from the jetty or the rocks beside it:
 * a band around the deck. Everywhere else the coastline still stops them.
 */
export function nearDock(x: number, z: number): boolean {
  return x <= DOCK.x0 && x >= DOCK.x1 - 6 && Math.abs(z - DOCK.z) <= DOCK.width / 2 + 5;
}

/** The walkable world extent for the A* grid. */
export const WALK_BOUNDS: [number, number, number, number] = [-25, -19, 50, 24];
