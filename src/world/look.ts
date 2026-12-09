/**
 * Every tunable visual constant. The `?debug` panel binds to this object and
 * "Copy look" produces text to paste straight back here.
 *
 * The look is a Cycladic villa at golden hour: dry-stone walls under thin
 * white roof slabs, a gravel courtyard with olives, scrub hills closing a
 * cove, and a deep blue-teal bay with the sun low in the west.
 */
export const look = {
  sky: {
    /** Sun elevation of the visible disc, degrees. */
    sunElevation: 5,
    /** Sun azimuth, degrees (270 = west). */
    sunAzimuth: 270,
    /** Elevation of the shadow-casting light, degrees. */
    lightElevation: 12,
    lightColor: "#ffc48c",
    lightIntensity: 2.4,
    hemiSky: "#c9d4e4",
    hemiGround: "#8a7554",
    hemiIntensity: 1.35,
    /** 0..1: how dark the sun's shadows go. */
    shadowIntensity: 0.72,
    zenith: "#35598f",
    horizon: "#efc79b",
    /** Horizon colour away from the sun (north, south and east). */
    horizonAway: "#cfc6c8",
    sunGlow: "#ffd9ab",
    sunDiscSize: 0.02,
    haze: 0.36,
    /** Which sky variant (M3 adds two more). */
    variant: 0,
  },
  fog: {
    color: "#cfbfb2",
    near: 70,
    far: 460,
  },
  water: {
    deep: "#0f3d63",
    shallow: "#2d8ca6",
    sunColor: "#ffd08a",
    glitter: 0.9,
    waveScale: 0.12,
    waveSpeed: 0.35,
    level: -2.4,
  },
  terrain: {
    /** Dry hillside soil. */
    soil: "#a8926b",
    /** Darker, damper soil in hollows and under scrub. */
    soilDark: "#7f6c4c",
    /** Exposed rock on the steeper ground and the shore. */
    rock: "#9a8f80",
    rockDark: "#6b635a",
    /** Fine gravel of the courtyard and the path. */
    gravel: "#d6cbb6",
    /** Bright chalky patches, like the white earth on Milos. */
    chalk: "#d8cdb9",
    scrub: "#7b8462",
    scrubDark: "#5b634a",
    scrubDry: "#a89a6c",
    dryGrass: "#c2a76a",
    olive: "#7f8b6c",
    oliveLight: "#a9b193",
    bark: "#6c5a44",
    /** The far coastline across the bay, before the fog takes it. */
    farCoast: "#8d8683",
    /** Overall vertical scale of the hills. */
    hillScale: 1.0,
    grassDensity: 1.0,
    grassHeight: 0.42,
    scrubDensity: 1.0,
    treeDensity: 1.0,
    sway: 0.05,
  },
  interior: {
    /** Self-illumination of indoor surfaces (0 = only real lights). */
    ambient: 0.2,
    /** 4500 K (neutral warm white) for every light in the house. */
    lightColor: "#ffdbba",
    /** Scaled with the colour so a room holds the same brightness at any temperature. */
    lightIntensity: 19,
    /**
     * How fast a room light falls off with distance (three's `decay`). Lower
     * is more ambient: less of a pool under the pendant, more light in the
     * corners.
     */
    lightDecay: 1.4,
    /** The lit shades and strips: a 4500 K source seen directly. */
    fixtureColor: "#fff0e0",
    /** The living room's table lamps: a small 4500 K light under each shade. */
    lampColor: "#ffdbba",
    lampIntensity: 3.5,
  },
  materials: {
    plaster: "#f0ebe2",
    /** The white roof slabs and fascias. */
    slab: "#f4efe6",
    concrete: "#b9b5ad",
    /** Dry-stacked local stone: the base tone of the procedural texture. */
    stone: "#b3a693",
    stoneLight: "#d3c8b6",
    stoneDark: "#8a7e70",
    mortar: "#a2978a",
    charcoal: "#2b2a2a",
    oak: "#b08a5a",
    /** Dark oiled beams, pergola posts and door planks. */
    timber: "#5a4532",
    /** The reed (kalami) layer over the beams and across the pergola. */
    reed: "#d4bf96",
    /** Aegean blue: the entrance doors. */
    aegean: "#2d5c98",
    bougainvillea: "#c22f7f",
    bougainvilleaLeaf: "#5c7a45",
    /** The jetty's timber, greyed by salt and sun. */
    dock: "#9c8e79",
    /** The sailboat: white gelcoat above a blue boot stripe, canvas the colour of old sails. */
    hull: "#f3efe6",
    hullBottom: "#2d5c98",
    sail: "#e9e1cf",
    frame: "#3b3a38",
    mat: "#f4f1eb",
    glassTint: "#cfe3ee",
    glassOpacity: 0.18,
    roughness: 0.85,
  },
  exposure: {
    base: 1.0,
    lambda: 6,
  },
  closing: {
    /** Hall light multiplier at closing time. */
    hallBoost: 1.8,
    durationMs: 4000,
  },
};

export type Look = typeof look;

/** Serialise `look` as TypeScript to paste back into this file. */
export function serialiseLook(l: Look): string {
  return `export const look = ${JSON.stringify(l, null, 2)};`;
}
