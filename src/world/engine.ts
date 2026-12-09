import * as THREE from "three";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import type { AboutBook, Book, Channel, Discovery, Feeds, PhotoManifest, Profile, RoomId, Work } from "@/content/types";
import { worldStore } from "@/lib/store";
import { TIERS, initialGovernor, governorStep, saveTier, type GovernorState, type Tier } from "@/lib/tier";
import type { Probe } from "@/lib/capabilities";
import { ROOM_ORDER, latestVideo } from "@/lib/content";
import {
  ARRIVAL_PATH, DOCK, EYE_HEIGHT, PLAYER_RADIUS, SPAWN, WALK_BOUNDS, allCollisionSegments, collisionPolygons, nearDock, roomAt, roomById, standTop,
  props as layoutProps, rooms, slotById, SCREENING, type Slot, type Vec2,
} from "./layout";
import { look } from "./look";
import { makeMaterials, applyLookToMaterials } from "./build/materials";
import { buildArchitecture } from "./build/architecture";
import { buildProps } from "./build/props";
import { buildBooks } from "./build/books";
import { buildDock } from "./build/dock";
import { channelTiles } from "./build/channels";
import { ensureFonts } from "./build/text";
import { buildSky } from "./sky/sky";
import { buildWater } from "./water/water";
import { buildTerrain, canStand, groundHeight, walkHeight } from "./terrain/terrain";
import { buildLighting } from "./lighting/lighting";
import { buildArt, type Art, type Pickable } from "./art/art";
import { buildPlayer } from "./art/player";
import { buildDiscoveries, type Discoveries } from "./discoveries/discoveries";
import { buildAudio } from "./audio/audio";
import { buildNavGrid, findPath, type NavGrid } from "./player/astar";
import { damp, makeInput, makePlayer, resetFrameInput, settlePlayer, stepPlayer, type InputState, type PlayerState } from "./player/controls";
import { makeGlide, stepGlide, type Glide } from "./player/glide";
import { runBenchmark } from "./bench";
import type { Post } from "./post/post";
import type { Debug } from "./debug/debug";

/**
 * createWorld(canvas, data, opts) — the plain three.js engine. One rAF loop;
 * state the page needs lives in the zustand store; nothing allocates per
 * frame. See PLAN.md "Engine (plain three.js)".
 */

export interface WorldData {
  works: Work[];
  discoveries: Discovery[];
  books: Book[];
  channels: Channel[];
  about: AboutBook;
  feeds: Feeds;
  photos: PhotoManifest;
  profile: Profile;
}

export interface WorldOptions {
  probe: Probe;
  tier: Tier;
  reducedMotion: boolean;
  touch: boolean;
  test?: boolean;
  debug?: boolean;
  /** Fixed time for repeatable renders (seconds). */
  fixedTime?: number;
  /** Skip the benchmark (tests, ?tier= override). */
  skipBenchmark?: boolean;
  onReady?: () => void;
  onProgress?: (label: string, p: number) => void;
}

export interface World {
  setArrivalProgress(p: number): void;
  enterWalk(): void;
  exitWalk(): void;
  goTo(id: string): void;
  next(dir: 1 | -1): void;
  /** The screening room's remote: play/pause the big screen, step back and forward through the videos. */
  tv: { toggle(): void; next(): void; prev(): void };
  pause(): void;
  resume(): void;
  dispose(): void;
  /** Test/debug hooks (also mounted on window.__rh outside production or with ?test). */
  hooks: Hooks;
}

export interface Hooks {
  ready(): Promise<void>;
  step(ms: number): void;
  /** n simulated frames of ms each; only the last one renders. */
  advance(ms: number, n: number): void;
  stats(): { swimming: boolean; calls: number; triangles: number; textures: number; textureMB: number; renderer: string; tier: Tier; pixelRatio: number; room: string; pos: [number, number]; yaw: number; pitch: number; y: number; eye: number };
  teleport(x: number, z: number, yawDeg?: number): void;
  walkTo(x: number, z: number): boolean;
  select(id: string): void;
  tour(): string[];
  found(id: string): boolean;
  room(): string;
  camera(name: string): void;
}

/** Yaw in three's convention: 0 → −Z, 90 → −X (west), 180 → +Z, 270 → +X. */
const CAMERA_BOOKMARKS: Record<string, { pos: [number, number]; yaw: number; pitch: number }> = {
  arrival: { pos: [44, 0], yaw: 90, pitch: -3 },
  door: { pos: [15, 0], yaw: 90, pitch: 0 },
  portico: { pos: [9.75, 0], yaw: 90, pitch: 0 },
  courtyard: { pos: [3, 0], yaw: 90, pitch: 0 },
  living: { pos: [-8, 0], yaw: 90, pitch: 2 },
  reading: { pos: [-4, 10.5], yaw: 90, pitch: 0 },
  screening: { pos: [5.4, 10.5], yaw: 270, pitch: 0 }, // behind the sofa, looking over it at the screen
  athletics: { pos: [-4, -10.5], yaw: 90, pitch: 0 },
  workshop: { pos: [3.2, -12.4], yaw: 245, pitch: -4 }, // by the desk, looking across at the bar and the kitchen
  deck: { pos: [-18, 0], yaw: 90, pitch: 2 },
};

export async function createWorld(canvas: HTMLCanvasElement, data: WorldData, opts: WorldOptions): Promise<World> {
  const store = worldStore;
  const test = !!opts.test;
  let tier: Tier = opts.tier;
  let spec = TIERS[tier];
  const report = (label: string, p: number) => opts.onProgress?.(label, p);

  /* ── Renderer ─────────────────────────────────────────────────────── */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: false,
    stencil: false,
    antialias: spec.antialias,
    powerPreference: spec.highPerformance ? "high-performance" : "default",
    preserveDrawingBuffer: test || new URLSearchParams(location.search).has("capture"),
    failIfMajorPerformanceCaveat: false,
  });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = look.exposure.base;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // The scene is static, so the map is computed once and then only when
  // something invalidates it — always through `lighting.refreshShadows()`.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(look.fog.color);
  const dpr = test ? 1 : window.devicePixelRatio || 1;
  let governor: GovernorState = initialGovernor(tier, dpr);
  renderer.setPixelRatio(governor.pixelRatio);

  const rendererName = (() => {
    const gl = renderer.getContext();
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    return String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  })();
  store.setState({ rendererName, tier });

  /* ── Scene ────────────────────────────────────────────────────────── */
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(look.fog.color, look.fog.near, look.fog.far);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);
  camera.rotation.order = "YXZ";

  const mats = makeMaterials();
  const sky = buildSky();
  const water = buildWater(sky.sunDir);
  const terrain = buildTerrain(spec.grassDensity * look.terrain.grassDensity, mats, 1);
  const arch = buildArchitecture(mats);
  /** Works that live on the workshop computer, in slot order. */
  const apps = data.works.filter((w) => slotById(w.slot)?.kind === "app").sort((a, b) => a.slot.localeCompare(b.slot));
  const isApp = (id: string) => apps.some((w) => w.id === id);
  const propsResult = buildProps(layoutProps, mats, apps);
  const books = buildBooks(data.books);
  const dock = buildDock(mats);
  const lighting = buildLighting(renderer, spec.shadowMapSize);
  scene.add(sky.mesh, water.mesh, terrain.group, arch.group, propsResult.group, books.group, dock.group, lighting.group);
  report("Building", 0.3);

  /* ── Player ───────────────────────────────────────────────────────── */
  const segments = allCollisionSegments();
  let nav: NavGrid | null = null;
  const navReady = () => (nav ??= buildNavGrid(segments, WALK_BOUNDS, PLAYER_RADIUS, 0.25, collisionPolygons()));
  const player: PlayerState = makePlayer(
    [SPAWN.at[0], SPAWN.at[1]],
    THREE.MathUtils.degToRad(SPAWN.yawDeg),
    THREE.MathUtils.degToRad(SPAWN.pitchDeg),
  );
  const input: InputState = makeInput();
  let glide: Glide | null = null;
  let mode: "page" | "walk" = "page";
  /**
   * In the bay. Off the jetty there is no floor: the visitor drops to the
   * water line, floats there looking about for `DOCK.floatSeconds`, and is
   * then put back at the jetty's landward end. `t` counts the float.
   */
  let swim: { t: number } | null = null;
  /** The ground a step may land on: the island, the jetty, and the water beside it. */
  const standOrSwim = (x: number, z: number) => canStand(x, z) || nearDock(x, z);
  /** Low walls and tables as a surface above the ground: jump onto one and stand there. */
  const surface = (x: number, z: number) => Math.max(0, standTop(x, z, groundHeight) - walkHeight(x, z));
  /** Eye height over the water while floating: chin just clear of it. */
  const FLOAT_EYE = 0.4;

  const arrivalCurve = new THREE.CatmullRomCurve3(
    ARRIVAL_PATH.map(([x, z]) => new THREE.Vector3(x, EYE_HEIGHT, z)),
    false,
    "centripetal",
  );
  let arrivalTarget = 0;
  let arrivalSmoothed = 0;
  /** False after leaving walk mode: the camera holds until the next scroll. */
  let scrollDriven = true;
  const _v = new THREE.Vector3();

  // Eye height above the ground, which rises on the dunes outside. The
  // height eases so steps in the terrain mesh never jolt the view. A jump
  // rides on top of the eased height, undamped, so the arc keeps its snap.
  let eyeY = EYE_HEIGHT;
  const applyCamera = (dt = 0) => {
    // Afloat, the eye settles on the swell instead of the ground; the drop
    // from the deck is the same easing, a touch slower, so it reads as a fall.
    const bob = swim && !opts.reducedMotion ? Math.sin(swim.t * 2.4) * 0.06 : 0;
    const groundY = swim ? look.water.level + FLOAT_EYE + bob : walkHeight(player.pos[0], player.pos[1]) + EYE_HEIGHT;
    eyeY = dt > 0 ? damp(eyeY, groundY, swim ? 7 : 10, dt) : groundY;
    camera.position.set(player.pos[0], eyeY + player.y, player.pos[1]);
    camera.rotation.set(player.viewPitch, player.viewYaw, 0);
  };
  applyCamera();

  /* ── Post-processing handle (created only on the high tier) ───────── */
  let post: Post | null = null;
  // GTAO stays off until M3 decides it earns its cost.
  const GTAO_ENABLED = false;

  /* ── Resize ───────────────────────────────────────────────────────── */
  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // 55° vertical, but never narrower than 42° horizontal on portrait screens.
    const vfov = 55;
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(vfov / 2)) * camera.aspect);
    camera.fov = hfov < THREE.MathUtils.degToRad(42)
      ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(21)) / camera.aspect))
      : vfov;
    camera.updateProjectionMatrix();
    post?.setSize(w, h);
    player3d?.resize(w, h);
    // Test mode has no loop; a resize would otherwise leave a blank buffer.
    if (test && sceneReady) renderOnce();
  };
  let sceneReady = false;
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  /** The big screen's on-wall player (art/player.ts); built with the art, below. */
  let player3d: ReturnType<typeof buildPlayer> | null = null;
  resize();

  /* ── Art (needs fonts and, later, KTX2) ───────────────────────────── */
  await ensureFonts();
  let ktx2: KTX2Loader | null = null;
  const propObjects = new Map<string, THREE.Object3D>();
  for (const b of propsResult.built) propObjects.set(b.id, b.object);
  // The bookcases themselves are pick targets: a tap anywhere on one takes a
  // book down (see `nextBook`), rather than walking the visitor over.
  const bookcases: THREE.Object3D[] = [];
  for (const p of layoutProps) {
    if (p.shape !== "bookshelf") continue;
    const o = propObjects.get(p.id);
    if (!o) continue;
    o.traverse((c) => void (c.userData.target = "bookshelf"));
    bookcases.push(o);
  }
  /**
   * Books come off the shelf in a shuffled order, every one once before any
   * repeats, so a visitor tapping the case keeps meeting new titles.
   */
  let deck: string[] = [];
  const nextBook = (): string | undefined => {
    if (deck.length === 0) {
      deck = data.books.map((b) => b.id);
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j]!, deck[i]!];
      }
      // Never hand out the same book twice running across a reshuffle.
      const last = store.getState().selectedWorkId;
      if (deck.length > 1 && `book:${deck[deck.length - 1]}` === last) deck.unshift(deck.pop()!);
    }
    return deck.pop();
  };
  const art: Art = await buildArt(
    {
      works: data.works,
      channels: data.channels,
      about: data.about,
      videos: data.feeds.videos,
      essays: data.feeds.essays,
      photos: data.photos, // textures load after the arrival is interactive (KTX2 decoder ≈260 KB)
      profile: data.profile,
    },
    tier,
    mats,
  );
  // Tests render on demand, with no loop to pick the pictures up later.
  if (test) await art.loaded;
  scene.add(art.group);
  // The big screen plays videos on the wall itself: a CSS3D layer over the
  // canvas carries the embed, driven from `playing` in the store. Leaving the
  // room, or the world, stops it.
  /** The screen's videos, in feed order; Back and Next on the remote step through them. */
  const reel = data.feeds.videos;
  const stepVideo = (dir: 1 | -1): string | null => {
    const cur = store.getState().playing;
    const i = cur ? reel.findIndex((v) => v.id === cur) : -1;
    if (i < 0) return latestVideo(data.feeds)?.id ?? reel[0]?.id ?? null;
    return reel[(i + dir + reel.length) % reel.length]?.id ?? null;
  };
  {
    const screen = slotById("screening-screen");
    if (screen && canvas.parentElement && !test) {
      player3d = buildPlayer(
        canvas.parentElement,
        screen,
        (state) => {
          if (state === "playing") store.setState({ paused: false });
          else if (state === "paused") store.setState({ paused: true });
          // The reel runs on: when one ends the next starts.
          else if (state === "ended" && store.getState().playing) store.setState({ playing: stepVideo(1) });
        },
        // The close button in the picture's corner: back to the channel page.
        () => store.setState({ playing: null }),
      );
      player3d.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
    }
  }
  /** The remote's buttons (world.tv): play/pause, and back/next through the reel. */
  const tv = {
    toggle: () => {
      const st = store.getState();
      if (!st.playing) store.setState({ playing: stepVideo(1) });
      else player3d?.command(st.paused ? "playVideo" : "pauseVideo");
    },
    next: () => store.setState({ playing: stepVideo(1) }),
    prev: () => store.setState({ playing: stepVideo(-1) }),
  };
  const unsubPlaying = store.subscribe((s, prev) => {
    if (s.playing === prev.playing) return;
    player3d?.set(s.playing);
    store.setState({ paused: false });
    lastActivity = performance.now();
    // When a video starts the visitor steps back to the viewing spot behind
    // the sofa, where the screen fills the view without swallowing it.
    if (s.playing && !prev.playing && currentRoom === "screening") {
      const tv = findPickable("tv");
      if (tv && Math.hypot(player.pos[0] - SCREENING.viewAt[0], player.pos[1] - SCREENING.viewAt[1]) > 0.5) {
        glideTo({ ...tv, standAt: SCREENING.viewAt });
      }
    }
  });
  // The signature plaque is a discovery that lives in the art group.
  art.group.traverse((o) => {
    if (o.userData.propId === "door-signature") propObjects.set("door-signature", o);
  });
  // The computer is a pickable of its own: tap any part of the desk (or
  // come to it on the tour) and the desktop opens. The pseudo-slot stands the
  // visitor in front of the desk, looking at the screen.
  const extraPickables: Pickable[] = [];
  const computerProp = layoutProps.find((p) => p.params?.opens === "computer");
  const computerObj = computerProp && propObjects.get(computerProp.id);
  if (computerProp && computerObj) {
    computerObj.traverse((o) => void (o.userData.target = "computer"));
    const yaw = THREE.MathUtils.degToRad(computerProp.yaw ?? 0);
    const slot: Slot = { id: computerProp.id, room: computerProp.room, kind: "app", at: computerProp.at, yaw: computerProp.yaw ?? 0, size: [2, 1] };
    extraPickables.push({
      object: computerObj,
      target: "computer",
      slot,
      lookAt: new THREE.Vector3(computerProp.at[0], computerProp.at[1] + 1.2, computerProp.at[2]),
      standAt: [computerProp.at[0] + Math.sin(yaw) * 1.6, computerProp.at[2] + Math.cos(yaw) * 1.6],
    });
  }
  // The remote on the screening room's coffee table: tap it from anywhere
  // in the room (or come to it on the tour) and the visitor picks it up at
  // the viewing spot, facing the screen, with the remote docked in hand.
  const remoteProp = layoutProps.find((p) => p.params?.opens === "remote");
  const remoteObj = remoteProp && propObjects.get(remoteProp.id);
  const screenSlot = slotById("screening-screen");
  if (remoteProp && remoteObj && screenSlot) {
    remoteObj.traverse((o) => void (o.userData.target = "remote"));
    const slot: Slot = { id: remoteProp.id, room: remoteProp.room, kind: "plate", at: remoteProp.at, yaw: remoteProp.yaw ?? 0, size: [0.5, 0.5] };
    extraPickables.push({
      object: remoteObj,
      target: "remote",
      slot,
      lookAt: new THREE.Vector3(...screenSlot.at),
      standAt: SCREENING.viewAt,
    });
  }
  // The portico's channel table: each tile is its own target (set by the
  // builder); gliding to one stands the visitor in front of it.
  for (const p of layoutProps) {
    if (p.shape !== "channeltable" || !propObjects.get(p.id)) continue;
    for (const t of channelTiles(p)) {
      const target = `channel:${t.id}`;
      let object: THREE.Object3D | undefined;
      propObjects.get(p.id)!.traverse((o) => void (!object && o.userData.target === target && (object = o)));
      if (!object) continue;
      const slot: Slot = { id: `${p.id}-${t.id}`, room: p.room, kind: "plate", at: t.at, yaw: p.yaw ?? 0, size: [0.42, 0.42] };
      extraPickables.push({ object, target, slot, lookAt: new THREE.Vector3(...t.at), standAt: t.standAt });
    }
  }
  const discoveries: Discoveries = buildDiscoveries(data.discoveries, propObjects, opts.reducedMotion);
  scene.add(discoveries.group);
  report("Hanging", 0.6);

  await renderer.compileAsync(scene, camera);
  lighting.refreshShadows();
  report("Warming up", 0.8);

  /* ── Tier application ─────────────────────────────────────────────── */
  const applyTier = async (t: Tier) => {
    tier = t;
    spec = TIERS[t];
    governor = initialGovernor(t, dpr);
    renderer.setPixelRatio(governor.pixelRatio);
    lighting.sun.shadow.mapSize.set(spec.shadowMapSize, spec.shadowMapSize);
    lighting.sun.shadow.map?.dispose();
    lighting.sun.shadow.map = null;
    lighting.refreshShadows();
    terrain.setGrassDensity(spec.grassDensity * look.terrain.grassDensity);
    if (spec.post === "aa+gtao" && !post && !test && look.sky.variant >= 0 && GTAO_ENABLED) {
      const { buildPost } = await import("./post/post");
      post = buildPost(renderer, scene, camera, opts.probe.samples);
      resize();
    } else if (spec.post !== "aa+gtao" && post) {
      post.dispose();
      post = null;
    }
    store.setState({ tier: t });
  };
  /* ── Rendering ────────────────────────────────────────────────────── */
  const renderOnce = () => {
    if (post && governor.level === 0) post.render();
    else renderer.render(scene, camera);
    player3d?.render(camera);
  };

  if (!opts.skipBenchmark && !test) {
    store.setState({ engineStatus: "benchmarking" });
    const result = await runBenchmark(tier, renderOnce, applyTier);
    if (result.tier !== tier) await applyTier(result.tier);
    saveTier(tier);
  } else {
    await applyTier(tier);
  }

  /* ── Late loads: KTX2 decoder and photos, after the arrival is live ── */
  const loadPhotos = async () => {
    if (Object.keys(data.photos).length === 0) return;
    ktx2 = new KTX2Loader().setTranscoderPath("/basis/").detectSupport(renderer);
    await art.loadPhotos(ktx2, tier);
  };

  /* ── Picking ──────────────────────────────────────────────────────── */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();

  const walkables: THREE.Object3D[] = [terrain.ground, dock.deck];
  const pickablesAll = (): THREE.Object3D[] => [
    ...art.pickables.map((p) => p.object),
    ...propsResult.pickables,
    ...books.pickables,
    ...bookcases,
    ...(propObjects.get("door-signature") ? [propObjects.get("door-signature")!] : []),
  ];
  // Invisible pick planes still intersect (Raycaster ignores `visible`), which is what we want.

  const allPickables = (): Pickable[] => [...art.pickables, ...extraPickables];
  const findPickable = (target: string): Pickable | undefined => allPickables().find((p) => p.target === target);

  const handleSelect = (target: string) => {
    // The computer: the desktop overlay, opened on an app when a work was asked for by id.
    if (target === "computer" || isApp(target)) {
      store.setState({ selectedWorkId: target === "computer" ? null : target, overlay: "computer" });
      return;
    }
    if (target.startsWith("video:")) {
      // In the screening room the video plays on the big screen; the
      // courtyard's screen (and a world without the layer) uses the dialog.
      const id = target.slice(6);
      if (player3d && currentRoom === "screening") store.setState({ playing: id, selectedVideoId: null, overlay: null });
      else store.setState({ selectedVideoId: id, selectedWorkId: null, overlay: "video" });
      return;
    }
    // The remote opens as its own overlay; the big screen, reached without
    // a tap on a particular tile (the tour), opens the channel.
    if (target === "remote") {
      store.setState({ selectedWorkId: null, overlay: null, remoteUp: true });
      return;
    }
    if (target === "tv") {
      store.setState({ selectedWorkId: "channel:youtube", overlay: "label" });
      return;
    }
    // The book on the portico stand opens as a spread, like a book off the shelf.
    if (target === "lectern") {
      store.setState({ selectedWorkId: "lectern", overlay: "book" });
      return;
    }
    if (target.startsWith("channel:") || target.startsWith("essay:")) {
      store.setState({ selectedWorkId: target, overlay: "label" });
      return;
    }
    if (target.startsWith("slot:")) return;
    // A book off the shelf opens as a spread of its own; a tap on the case
    // itself (a filler spine, a shelf board) takes the next one from the deck.
    if (target === "bookshelf") {
      const id = nextBook();
      if (id) store.setState({ selectedWorkId: `book:${id}`, overlay: "book" });
      return;
    }
    if (target.startsWith("book:")) {
      deck = deck.filter((id) => `book:${id}` !== target);
      store.setState({ selectedWorkId: target, overlay: "book" });
      return;
    }
    store.setState({ selectedWorkId: target, overlay: "label" });
  };

  const inNav = (x: number, z: number) => {
    const [x0, z0, x1, z1] = WALK_BOUNDS;
    return x >= x0 && x <= x1 && z >= z0 && z <= z1;
  };
  const walkTo = (x: number, z: number): boolean => {
    if (!canStand(x, z)) return false;
    // The nav grid covers the villa, where there are walls to route around.
    // Out on the hillside there are none, so walk straight at it.
    const direct = !inNav(x, z) || !inNav(player.pos[0], player.pos[1]);
    const path = direct
      ? ([[player.pos[0], player.pos[1]], [x, z]] as Vec2[])
      : findPath(navReady(), [player.pos[0], player.pos[1]], [x, z]);
    if (!path) return false;
    glide = null;
    player.path = path;
    player.pathIndex = 1;
    return true;
  };

  const glideTo = (p: Pickable, onLand?: () => void) => {
    const path = findPath(navReady(), [player.pos[0], player.pos[1]], p.standAt);
    if (!path) {
      onLand?.();
      return;
    }
    player.path = null;
    glide = makeGlide(path, EYE_HEIGHT, player.viewYaw, player.viewPitch, p.lookAt, opts.reducedMotion || store.getState().reducedMotion, () => {
      const end = path[path.length - 1]!;
      player.pos[0] = end[0];
      player.pos[1] = end[1];
      player.yaw = glide!.endYaw;
      player.pitch = glide!.endPitch;
      settlePlayer(player);
      glide = null;
      onLand?.();
    });
  };

  const goTo = (id: string) => {
    const app = isApp(id);
    const p = app ? findPickable("computer") : findPickable(id) ?? findPickable(`video:${id}`) ?? findPickable(`essay:${id}`);
    if (!p) return;
    glideTo(p, () => handleSelect(app ? id : p.target));
  };

  const tourOrder = (): Pickable[] => {
    const byRoom = new Map<RoomId, Pickable[]>();
    for (const p of allPickables()) {
      if (p.target.startsWith("slot:")) continue;
      const r = p.slot.room;
      if (!byRoom.has(r)) byRoom.set(r, []);
      byRoom.get(r)!.push(p);
    }
    const out: Pickable[] = [];
    for (const r of ROOM_ORDER) for (const p of byRoom.get(r) ?? []) out.push(p);
    return out;
  };
  let tourIndex = -1;
  const next = (dir: 1 | -1) => {
    const order = tourOrder();
    if (order.length === 0) return;
    tourIndex = (tourIndex + dir + order.length) % order.length;
    const p = order[tourIndex]!;
    store.setState({ overlay: null });
    glideTo(p, () => handleSelect(p.target));
  };

  /**
   * `walkOnTap`: a tap on the floor walks there. True for touch and pen,
   * where there is no other way to move; false for a mouse, where W A S D
   * does the walking and the mouse only looks and picks things up.
   */
  /** True when the click landed on something and was acted on. */
  const pointerPick = (clientX: number, clientY: number, walkOnTap: boolean): boolean => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(pickablesAll(), true);
    const first = hits[0];
    if (first && first.object.userData.target === "bookshelf" && first.distance >= 6) {
      // The case is big enough to tap from across the room; opening a book
      // is the response either way, not a walk over to it.
      handleSelect("bookshelf");
      return true;
    }
    // Pieces take a tap from within 6 m; the big screen and the remote from
    // anywhere in the room, since the screen fills the wall behind the sofa
    // and the remote is how the room is meant to be used.
    if (first && (first.distance < 6 || first.object.userData.target === "tv" || first.object.userData.target === "remote")) {
      let o: THREE.Object3D | null = first.object;
      while (o && !o.userData.target && !o.userData.propId) o = o.parent;
      const propId = o?.userData.propId as string | undefined;
      if (propId && discoveries.byProp.has(propId)) {
        const did = discoveries.byProp.get(propId)!;
        if (discoveries.found(did)) {
          store.setState({ selectedWorkId: `discovery:${did}`, overlay: "label" });
          return true;
        }
      }
      const target = o?.userData.target as string | undefined;
      if (target && !target.startsWith("slot:")) {
        // A tap on the big screen lands on a tile or the channel itself, by
        // where on the page it fell.
        const selected = target === "tv" && first.uv ? art.tvTarget(first.uv) : target;
        const p = findPickable(target);
        if (p) glideTo(p, () => handleSelect(selected));
        else handleSelect(selected);
        return true;
      }
    }
    // Floor tap → walk there, where tapping is all a visitor has. The hillside
    // is not the y=0 plane, so pick the ground mesh (and the jetty's deck)
    // first and keep the plane only as a fallback.
    if (!walkOnTap) return false;
    const ground = raycaster.intersectObjects(walkables, false)[0];
    if (ground) return walkTo(ground.point.x, ground.point.z);
    if (raycaster.ray.intersectPlane(floorPlane, hit)) return walkTo(hit.x, hit.z);
    return false;
  };

  /* ── Input listeners (walk mode only) ─────────────────────────────── */
  /**
   * Held keys by physical key (`e.code`), so a key goes up under the name it
   * went down with. `e.key` doesn't promise that: on a Mac ⌥W goes down as "w"
   * and comes up as "∑", and the W is held for good.
   */
  const keys = new Set<string>();
  /**
   * Mouse look. A click on the canvas takes the pointer, and from then on
   * moving the mouse looks: no button held, no flicking the same 200 px over
   * and over to turn around. While the pointer is taken there is no cursor to
   * aim with, so a click picks whatever the crosshair is on - the centre of
   * the screen - and that is why the crosshair appears with the lock.
   *
   * Dragging still looks when the pointer is free, which is what touch does
   * and what the first click before the lock does.
   */
  const locked = () => document.pointerLockElement === canvas;
  /** How long to give the browser to grant the lock before treating a click as a pick. */
  const LOCK_GRACE_MS = 120;
  /**
   * Two clicks on nothing, this close together, hand the cursor back. A
   * single one must not: most of any view is wall, floor and sea, so a miss
   * is the common case, and ejecting on one would throw the visitor out of
   * mouse-look every time they aimed slightly off a book.
   */
  const RELEASE_DOUBLE_MS = 400;
  let lastEmptyClickAt = 0;
  const takePointer = () => {
    if (locked() || store.getState().touch) return;
    // Chrome rejects a lock for a second after Escape released one; there is
    // nothing to do about it but let the visitor click again.
    void Promise.resolve(canvas.requestPointerLock()).catch(() => {});
  };
  const releasePointer = () => {
    if (locked()) document.exitPointerLock();
  };
  const onPointerLockChange = () => {
    store.setState({ pointerLocked: locked() });
    if (!locked()) {
      dragging = false;
      input.lookDx = 0;
      input.lookDy = 0;
    }
  };
  const onMouseMove = (e: MouseEvent) => {
    if (!locked() || mode !== "walk" || store.getState().overlay) return;
    input.lookDx += e.movementX;
    input.lookDy += e.movementY;
  };
  let dragging = false;
  let dragMoved = 0;
  let lastX = 0, lastY = 0;
  let pointerDownAt = 0;
  const onKeyDown = (e: KeyboardEvent) => {
    if (mode !== "walk" || store.getState().overlay) return;
    if (e.key === "Escape") return;
    // A shortcut is not a step, and macOS never sends the keyup for a key
    // pressed alongside ⌘.
    if (e.metaKey || e.ctrlKey) return;
    keys.add(e.code);
    if (e.key.toLowerCase() === "n") next(1);
    if (e.key.toLowerCase() === "p") next(-1);
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    glide = null;
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
    // macOS also swallows the keyup of any key let go while ⌘ is down (hold W,
    // take a screenshot, let go of W), so letting go of ⌘ lets go of the rest.
    if (e.key === "Meta") keys.clear();
  };
  const onPointerDown = (e: PointerEvent) => {
    if (mode !== "walk") return;
    if (locked()) return; // the up-click picks; there is nothing to drag
    dragging = true;
    dragMoved = 0;
    lastX = e.clientX;
    lastY = e.clientY;
    pointerDownAt = performance.now();
    canvas.setPointerCapture(e.pointerId);
    glide = null;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    dragMoved += Math.abs(dx) + Math.abs(dy);
    input.lookDx += dx;
    input.lookDy += dy;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (locked()) {
      // Aimed with the crosshair, so the pick is the middle of the canvas.
      const r = canvas.getBoundingClientRect();
      const hit = pointerPick(r.left + r.width / 2, r.top + r.height / 2, false);
      const now = performance.now();
      if (hit) {
        lastEmptyClickAt = 0;
      } else if (now - lastEmptyClickAt < RELEASE_DOUBLE_MS) {
        releasePointer();
        lastEmptyClickAt = 0;
      } else {
        lastEmptyClickAt = now;
      }
      return;
    }
    if (!dragging) return;
    dragging = false;
    const tap = dragMoved < 8 && performance.now() - pointerDownAt < 400;
    if (!tap) return;
    if (e.pointerType === "mouse") {
      // The first click takes the pointer rather than picking: with a cursor
      // still on screen there is no crosshair to have aimed with.
      const { clientX, clientY } = e;
      takePointer();
      // Not every browser will hand the pointer over - an embedded pane or a
      // policy can refuse it, and `requestPointerLock` resolves either way.
      // Where it is refused the click still has to do something, so it picks
      // where it fell and dragging stays the way to look.
      window.setTimeout(() => {
        if (!locked() && mode === "walk" && !store.getState().overlay) pointerPick(clientX, clientY, false);
      }, LOCK_GRACE_MS);
      return;
    }
    pointerPick(e.clientX, e.clientY, true);
  };
  const onWheel = (e: WheelEvent) => {
    if (mode !== "walk" || store.getState().overlay) return;
    e.preventDefault();
    input.wheelDy += e.deltaY;
    input.wheelDx += e.deltaX;
    glide = null;
  };
  const onBlur = () => keys.clear();

  const attach = () => {
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("mousemove", onMouseMove);
    document.addEventListener("pointerlockchange", onPointerLockChange);
  };
  const detach = () => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointercancel", onPointerUp);
    canvas.removeEventListener("wheel", onWheel);
    canvas.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("pointerlockchange", onPointerLockChange);
    releasePointer();
    keys.clear();
  };

  const readKeys = () => {
    input.forward = (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0);
    input.strafe = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
    input.turn = (keys.has("KeyE") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyQ") || keys.has("ArrowLeft") ? 1 : 0);
    input.tilt = (keys.has("ArrowUp") ? 1 : 0) - (keys.has("ArrowDown") ? 1 : 0);
    input.fast = keys.has("ShiftLeft") || keys.has("ShiftRight");
    input.jump = keys.has("Space");
  };

  /* ── Loop ─────────────────────────────────────────────────────────── */
  const audio = buildAudio();
  let raf = 0;
  let running = false;
  let paused = false;
  let lastTime = performance.now();
  let lastActivity = performance.now();
  let exposureTarget = look.exposure.base;
  let currentRoom: RoomId = "outside";
  const frameWindow: number[] = [];
  let windowStart = performance.now();
  const refresh = 1000 / 60;
  let fpsAccum = 0, fpsCount = 0;
  let debug: Debug | null = null;
  let disposed = false;

  const textureMB = () => {
    let bytes = 0;
    const seen = new Set<THREE.Texture>();
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.MeshStandardMaterial;
      const t = m.map;
      if (t && !seen.has(t)) {
        seen.add(t);
        const img = t.image as { width?: number; height?: number } | undefined;
        const w = img?.width ?? 0, h = img?.height ?? 0;
        // Compressed textures ≈ 1 byte/px with mips; canvas/uncompressed = 4 bytes/px × 1.33.
        bytes += t instanceof THREE.CompressedTexture ? w * h * 1.0 : w * h * 4 * 1.33;
      }
    });
    bytes += spec.shadowMapSize * spec.shadowMapSize * 4;
    return bytes / (1024 * 1024);
  };

  const updatePerf = () => {
    const r = renderer.info;
    store.setState({
      perf: {
        fps: fpsCount ? Math.round(1000 / (fpsAccum / fpsCount)) : 0,
        pixelRatio: governor.pixelRatio,
        drawCalls: r.render.calls,
        triangles: r.render.triangles,
        textureMB: Math.round(textureMB()),
      },
    });
    fpsAccum = 0;
    fpsCount = 0;
  };

  const applyGovernor = () => {
    renderer.setPixelRatio(governor.pixelRatio);
    const level = governor.level;
    terrain.setGrassDensity(spec.grassDensity * look.terrain.grassDensity * (level >= 2 ? 0.5 : 1));
    const shadow = level >= 3 ? spec.shadowMapSize / 2 : spec.shadowMapSize;
    if (lighting.sun.shadow.mapSize.x !== shadow) {
      lighting.sun.shadow.mapSize.set(shadow, shadow);
      lighting.sun.shadow.map?.dispose();
      lighting.sun.shadow.map = null;
      lighting.refreshShadows();
    }
  };

  const frame = (dtMs: number, now: number, render = true, throttled = false) => {
    const dt = Math.min(0.1, dtMs / 1000);
    debug?.begin();

    // Arrival: ease toward the scroll-driven target.
    if (mode === "page" && !scrollDriven) {
      applyCamera();
    } else if (mode === "page") {
      arrivalSmoothed = opts.reducedMotion
        ? arrivalTarget
        : THREE.MathUtils.damp(arrivalSmoothed, arrivalTarget, 6, dt);
      arrivalCurve.getPointAt(THREE.MathUtils.clamp(arrivalSmoothed, 0, 1), _v);
      player.pos[0] = _v.x;
      player.pos[1] = _v.z;
      // Look slightly toward the door as we approach; keep the spawn yaw otherwise.
      player.yaw = THREE.MathUtils.degToRad(SPAWN.yawDeg);
      player.pitch = THREE.MathUtils.degToRad(SPAWN.pitchDeg) * (1 - arrivalSmoothed * 0.6);
      player.viewYaw = player.yaw;
      player.viewPitch = player.pitch;
      applyCamera(dt);
    } else if (glide) {
      if (stepGlide(glide, dt, camera)) {
        const g = glide;
        g.onDone?.();
        if (glide === g) glide = null;
      }
      lastActivity = now;
    } else if (swim) {
      // Afloat: looking is free, walking is not, and the tide has the last word.
      readKeys();
      input.forward = 0;
      input.strafe = 0;
      input.jump = false;
      input.wheelDy = 0;
      player.wheelVel = 0;
      player.path = null;
      player.y = 0;
      player.vy = 0;
      stepPlayer(player, input, dt, PLAYER_RADIUS, segments, standOrSwim, surface);
      swim.t += dt;
      lastActivity = now;
      if (swim.t >= DOCK.floatSeconds) {
        swim = null;
        hooks.teleport(DOCK.start[0], DOCK.start[1], DOCK.startYaw);
      } else applyCamera(dt);
    } else {
      readKeys();
      if (stepPlayer(player, input, dt, PLAYER_RADIUS, segments, standOrSwim, surface)) lastActivity = now;
      // A step onto the water beside the jetty is a step off it.
      if (!canStand(player.pos[0], player.pos[1])) {
        swim = { t: 0 };
        player.path = null;
        player.y = 0;
        player.vy = 0;
      }
      applyCamera(dt);
    }
    resetFrameInput(input);

    // Room and exposure.
    const room = roomAt(player.pos[0], player.pos[1]);
    if (room !== currentRoom) {
      currentRoom = room;
      exposureTarget = look.exposure.base * roomById(room).exposure;
      store.setState({ room, ...(room !== "screening" ? { playing: null, remoteUp: false } : {}) });
    }
    renderer.toneMappingExposure = opts.reducedMotion
      ? exposureTarget
      : THREE.MathUtils.damp(renderer.toneMappingExposure, exposureTarget, look.exposure.lambda, dt);

    // Ambient motion (half speed under reduced motion).
    const ambient = opts.reducedMotion ? dt * 0.5 : dt;
    sky.update(ambient);
    water.update(ambient, camera);
    terrain.update(ambient);
    dock.update(ambient);
    discoveries.update(dt, now);
    lighting.setClosing(discoveries.closing);

    if (render) renderOnce();
    debug?.end();
    debug?.update();

    // Governor: 2 s windows of frame intervals. Frames we slowed down
    // ourselves — the 30 fps idle throttle — say nothing about what the device
    // can manage, so they never count: sampling them read as dropped frames
    // and ratcheted the quality down while the visitor simply stood still.
    if (test) return;
    if (throttled) {
      frameWindow.length = 0;
      windowStart = now;
      return;
    }
    frameWindow.push(dtMs);
    fpsAccum += dtMs;
    fpsCount++;
    if (now - windowStart >= 2000) {
      const { next: g, changed } = governorStep(governor, frameWindow, refresh);
      governor = g;
      if (changed) applyGovernor();
      frameWindow.length = 0;
      windowStart = now;
      updatePerf();
    }
  };

  const loop = (now: number) => {
    if (!running || disposed) return;
    raf = requestAnimationFrame(loop);
    const st = store.getState();
    if (paused || document.hidden || st.overlay) {
      lastTime = now;
      return;
    }
    // 30 fps after 4 s idle in walk mode (arrival stays smooth for scrolling).
    const idle = mode === "walk" && now - lastActivity > 4000 && !glide && !player.path;
    if (idle && now - lastTime < 1000 / 30 - 1) return;
    const dtMs = now - lastTime;
    lastTime = now;
    frame(dtMs, now, true, idle);
  };

  const start = () => {
    if (running || test) return;
    running = true;
    lastTime = performance.now();
    raf = requestAnimationFrame(loop);
  };
  const stop = () => {
    running = false;
    cancelAnimationFrame(raf);
  };

  // Test mode: fixed time, stepped manually; render one frame now so the canvas has content.
  let testClock = (opts.fixedTime ?? 1000) * 1000;
  const step = (ms: number) => {
    testClock += ms;
    frame(ms, testClock);
  };
  /** Simulate n frames of ms each, rendering only the last (software GL is slow). */
  const advance = (ms: number, n: number) => {
    for (let i = 0; i < n; i++) {
      testClock += ms;
      frame(ms, testClock, i === n - 1);
    }
  };

  /* ── Public API ───────────────────────────────────────────────────── */
  /**
   * Walk mode starts from wherever the camera is: the spawn point on a fresh
   * page, part-way down the path after scrolling, or at the door from the
   * "Step inside" button. The world is open from the first frame.
   */
  const enterWalk = () => {
    if (mode === "walk") return;
    mode = "walk";
    player.path = null;
    glide = null;
    settlePlayer(player);
    applyCamera();
    attach();
    lastActivity = performance.now();
    store.setState({ mode: "walk", hudVisible: true, overlay: null });
  };
  const exitWalk = () => {
    releasePointer();
    if (mode === "page") return;
    mode = "page";
    scrollDriven = false;
    detach();
    glide = null;
    player.path = null;
    // Nobody is left treading water behind the page: the tide hands them back now.
    if (swim) {
      swim = null;
      player.pos[0] = DOCK.start[0];
      player.pos[1] = DOCK.start[1];
      player.yaw = THREE.MathUtils.degToRad(DOCK.startYaw);
      settlePlayer(player);
      applyCamera();
    }
    store.setState({ mode: "page", hudVisible: false, overlay: null, selectedWorkId: null, playing: null, remoteUp: false });
  };

  // Open world: in page mode a movement key or a drag on the view enters walk
  // mode straight away, and the input that triggered it is not lost.
  // Only the keys that walk. The arrows look around once inside, but on the
  // page they stay the reader's: they scroll, and never yank them into walk mode.
  const MOVE_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE"]);
  const onPageKey = (e: KeyboardEvent) => {
    if (mode !== "page" || e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.code;
    if (!MOVE_KEYS.has(key)) return;
    const t = e.target as HTMLElement | null;
    if (t && /^(input|textarea|select)$/i.test(t.tagName)) return;
    if (store.getState().overlay) return;
    e.preventDefault();
    enterWalk();
    keys.add(key);
  };
  const onPagePointer = (e: PointerEvent) => {
    if (mode !== "page" || e.button !== 0) return;
    enterWalk();
    onPointerDown(e);
  };
  window.addEventListener("keydown", onPageKey);
  canvas.addEventListener("pointerdown", onPagePointer);

  // An overlay wants the cursor back: a book, the computer and the map are
  // all read with it, and there is nothing to aim at behind them.
  const unsubOverlay = store.subscribe((s, prev) => {
    if (s.overlay && !prev.overlay) releasePointer();
  });
  const unsubMuted = store.subscribe((s, prev) => {
    if (s.muted !== prev.muted) audio.setMuted(s.muted);
  });
  const onVisibility = () => {
    lastTime = performance.now();
    if (document.hidden) keys.clear(); // no keyup reaches a hidden tab
  };
  document.addEventListener("visibilitychange", onVisibility);

  const hooks: Hooks = {
    ready: () => Promise.resolve(),
    step,
    advance,
    stats: () => ({
      swimming: swim !== null,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      textures: renderer.info.memory.textures,
      textureMB: Math.round(textureMB() * 10) / 10,
      renderer: rendererName,
      tier,
      pixelRatio: governor.pixelRatio,
      room: currentRoom,
      pos: [player.pos[0], player.pos[1]],
      yaw: THREE.MathUtils.radToDeg(player.yaw),
      pitch: THREE.MathUtils.radToDeg(player.pitch),
      y: player.y,
      eye: camera.position.y,
    }),
    teleport: (x, z, yawDeg) => {
      if (mode !== "walk") enterWalk();
      glide = null;
      swim = null;
      player.path = null;
      player.pos[0] = x;
      player.pos[1] = z;
      if (yawDeg !== undefined) player.yaw = THREE.MathUtils.degToRad(yawDeg);
      settlePlayer(player);
      applyCamera();
    },
    walkTo: (x, z) => {
      if (mode !== "walk") enterWalk();
      return walkTo(x, z);
    },
    select: (id) => {
      if (mode !== "walk") enterWalk();
      goTo(id);
    },
    tour: () => tourOrder().map((p) => p.target),
    found: (id) => discoveries.found(id),
    room: () => currentRoom,
    camera: (name) => {
      const b = CAMERA_BOOKMARKS[name];
      if (!b) return;
      hooks.teleport(b.pos[0], b.pos[1], b.yaw);
      player.pitch = THREE.MathUtils.degToRad(b.pitch);
      settlePlayer(player);
      applyCamera();
    },
  };

  const world: World = {
    setArrivalProgress: (p) => {
      const next = THREE.MathUtils.clamp(p, 0, 1);
      if (next !== arrivalTarget) scrollDriven = true;
      arrivalTarget = next;
      lastActivity = performance.now();
      store.setState({ arrival: arrivalTarget });
    },
    enterWalk,
    exitWalk,
    tv,
    goTo: (id) => {
      if (mode !== "walk") enterWalk();
      goTo(id);
    },
    next,
    pause: () => {
      paused = true;
    },
    resume: () => {
      paused = false;
      lastTime = performance.now();
      lastActivity = lastTime;
    },
    dispose: () => {
      disposed = true;
      stop();
      detach();
      window.removeEventListener("keydown", onPageKey);
      canvas.removeEventListener("pointerdown", onPagePointer);
      ro.disconnect();
      unsubMuted();
      unsubOverlay();
      unsubPlaying();
      player3d?.dispose();
      document.removeEventListener("visibilitychange", onVisibility);
      debug?.dispose();
      post?.dispose();
      art.dispose();
      for (const b of propsResult.built) (b.object.userData.dispose as (() => void) | undefined)?.();
      discoveries.dispose();
      books.dispose();
      audio.dispose();
      ktx2?.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      for (const m of Object.values(mats)) m.dispose();
      renderer.dispose();
      delete (window as unknown as { __rh?: Hooks }).__rh;
    },
    hooks,
  };

  /* ── Debug panel ──────────────────────────────────────────────────── */
  const applyLook = () => {
    sky.applyLook();
    water.applyLook(sky.sunDir);
    terrain.applyLook();
    dock.applyLook();
    lighting.applyLook();
    applyLookToMaterials(mats);
    (scene.fog as THREE.Fog).color.set(look.fog.color);
    (scene.fog as THREE.Fog).near = look.fog.near;
    (scene.fog as THREE.Fog).far = look.fog.far;
    renderer.setClearColor(look.fog.color);
    exposureTarget = look.exposure.base * roomById(currentRoom).exposure;
  };
  if (opts.debug) {
    const { buildDebug } = await import("./debug/debug");
    debug = await buildDebug({
      renderer,
      applyLook,
      setTier: (t) => void applyTier(t),
      tier: () => tier,
      textureMB,
      bookmarks: Object.fromEntries(Object.keys(CAMERA_BOOKMARKS).map((k) => [k, () => hooks.camera(k)])),
    });
  }

  // Query-string conveniences: ?cam=, ?t= (handled by fixedTime), ?tier= (handled by the caller).
  const q = new URLSearchParams(location.search);
  const cam = q.get("cam");

  store.setState({ engineStatus: "ready" });
  sceneReady = true;
  if (test) {
    // Deterministic first frame; tests drive the rest through __rh.step.
    (window as unknown as { __rh: Hooks }).__rh = hooks;
    if (cam) hooks.camera(cam);
    step(16);
  } else {
    if (process.env.NODE_ENV !== "production" || q.has("test") || q.has("debug")) {
      (window as unknown as { __rh: Hooks }).__rh = hooks;
    }
    start();
    if (cam) hooks.camera(cam);
    // Late loads never block interactivity.
    const idle = (cb: () => void) => (typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(cb) : setTimeout(cb, 500));
    idle(() => void loadPhotos());
  }
  opts.onReady?.();
  void rooms;
  return world;
}
