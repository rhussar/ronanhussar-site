# ronanhussar.com: a calm pavilion by the water you can walk through (revised)

## Context

Ronan owns ronanhussar.com. It's registered at GoDaddy and currently shows a GoDaddy placeholder page. He wants a personal site covering:

- a bit about him, and his accomplishments
- six channels: YouTube (primary), Substack, X, Instagram, LinkedIn, GitHub
- his projects: Rontext, Quick Add Calendar, MacroFlow
- his athletics: marathons, triathlons, powerlifting, windsurfing

The agreed direction:

- **World:** a calm, first-person walk through a glass-and-concrete gallery pavilion on a shore at sunset.
- **Look:** "soft architectural", set on a Greek island (see *The island* below, added 2026-09-22).
- **Walls:** museum wall labels on everything.
- **Play:** gentle discoveries to find.
- **Audience:** mostly followers arriving from social links on phones, often inside in-app browsers.
- **Launch:** big reveal, with private previews until then.
- **Code:** public repo from launch day.
- **Analytics:** cookie-free.

This revision reviews the first draft against what makes a 3D site feel great: a fast first load, smooth performance on mid-range phones, polished motion, and real content that stays accessible and indexable. It also fills the gaps the draft left. Versions were checked with `npm view` on 2026-09-22.

## What changed, and why

| # | Change | Why |
|---|---|---|
| 1 | **React Three Fiber + drei → a plain three.js engine; React renders only the page and the HUD** | Next 16.3's App Router uses the React build bundled inside Next, a 19.3 canary (confirmed in 16.3.0), not the installed version. No stable React Three Fiber supports 19.3: 9.7.0 requires `react <19.3`, and v10 is still alpha. The draft already hand-built controls, collision, texture streaming, the frame loop, and shaders, so the frameworks added little beyond risk. |
| 2 | **An "Enter" button → scroll-to-walk over a pre-rendered poster** | The first thing people see (the LCP) becomes a real render of the scene, which loads as an image. Scrolling is the gesture every visitor already uses. The page scrolls normally and the camera follows; nothing hijacks the scroll. The text stays real HTML. |
| 3 | **WebP photo textures → KTX2 (ETC1S) for photos on the walls** | 4–8× less GPU memory than uncompressed images, no decoding on the main thread, and texture uploads that don't stutter. That matters for about 60 photos inside in-app browsers. The decoder (≈260 KB gzipped, measured) loads after the arrival scene is ready. Keeping each room's photos resident replaces the draft's multi-resolution unloading logic. |
| 4 | **Added a real asset pipeline** | The draft named a `props.glb` but never said how to make one. Now: gltf-transform 4.5 → meshopt-compressed geometry plus KTX2 textures. The meshopt decoder is 7.7 KB gzipped (measured), and there's no Draco. |
| 5 | **Quality tier from device guesses → a measured warm-up benchmark, saved per visitor** | Safari has no `navigator.deviceMemory`, and every iPhone reports its GPU as "Apple GPU", so guessing can't tell iPhones apart. Timing the actual scene can. |
| 6 | **postprocessing / n8ao → three's built-in EffectComposer + GTAOPass (top tier only, optional)** | Drops one dependency and the `three <0.187` version pin it forced, all for a single optional effect. |
| 7 | **troika-three-text → text drawn onto canvas textures with the site's own fonts** | troika is ≥69 KB gzipped (measured), runs its own worker, and fetches fallback glyphs from a CDN. That's too much for a handful of plaques and titles. |
| 8 | **Base UI → native `<dialog>` plus a simple show/hide toggle** | Modal behaviour, Esc to close, and blocking the page behind are built into browsers now. Base UI would be a dependency for two dialogs. |
| 9 | **maath → `THREE.MathUtils.damp`** | three already has frame-rate-independent smoothing. |
| 10 | **`/#id` hash links → `/w/[id]` permalinks** | Followers share single pieces. Hash links all show the same link preview and aren't indexed as separate pages. Each permalink is static and gets its own preview image. |
| 11 | **Added specs for animation, SSR/hydration, runtime tiers, dev tooling, and headless WebGL testing** | The draft left these underspecified. See the sections below. |
| 12 | **Added `vite` 8.3.0 and `@types/node` 24** | vitest 5 requires vite, and the Vercel runtime is Node 24. |
| — | **WebGPU: not now** | three's WebGPURenderer works and falls back to WebGL2. For a static scene of about 150 draw calls, though, the gains are small. The custom GLSL for the sky, water, and fog would need rewriting in TSL, and WebGPU inside in-app browsers is less proven. Revisit after launch. |

## Decisions I need from you

1. **Arrival: scroll-to-walk (recommended) or an Enter button?**
2. **Stack: plain three.js (recommended).** Confirm, or say you'd rather keep React Three Fiber and accept the React 19.3 risk.
3. **KTX2 encoder:** I'll start with the npm package `ktx2-encoder` 0.6.0. It needs no install, but it's pre-1.0 with one maintainer. If its quality or speed disappoints in the M1 test, you'd need to install Khronos KTX-Software (`toktx`, the reference encoder). It isn't in Homebrew, so it's a signed .pkg from GitHub that asks for your password.
4. **Later, at M3:** if the real-time lighting looks flat on phones, install Blender 5.2.2 (a Homebrew cask, about 1 GB) so I can pre-bake the building's lighting into lightmaps.

## The experience

### Arrival: scroll to walk

The page opens on a still image rendered from the scene: the pavilion 31 m down a shore path at dusk, with the sun low (4.5°) behind the building, visible through a notch in the roofline, and the water glittering on both sides. Wall-text panels sit over it (the intro, On view now, the channels), and they're real HTML.

Once the engine is ready, the live 3D view replaces the image from the exact same camera position, so the swap isn't visible.

Scrolling walks the visitor down the path, past mile markers 25 and 26 and over the inlaid 26.2 finish line. At the door, "Step inside" switches to free walking: the page stops scrolling and the HUD appears.

For visitors with reduced motion, no WebGL, or Save-Data on:
- The still image stays and the page scrolls like a normal page.
- A "Walk in (≈3 MB)" button offers the world.

### Layout (metres; Y up; west (−X) = water and sun; single step-free level)

Revised 2026-09-22 to Ronan's plan: a ring of rooms around an open courtyard,
with the sea terrace along the whole west side. The building shell spans
X −13..+13 by Z −14..+14; the terrace adds X −24..−13.

| Space | Footprint (X × Z) | Ceiling | Contents |
|---|---|---|---|
| Entry portico | +6.5..+13 × −7..+7 | 3.4 m | The arched entrance; **the open book** on a marble stand before an Aegean-blue arched niche on the north wall, an olive in a pithos in each north corner (a few words about Ronan across two pages, signed; `site.about`), X notice board south, six channel leaflets and the catalogue beside the door; a window either side of the door and two onto the courtyard |
| Courtyard | −6.5..+6.5 × −7..+7 | open | Flagstones with white joints, the long stone table, an old olive in a dry-stone planter; an arch into every room |
| Living room | −13..−6.5 × −7..+7 | 5.0 m | A Greek sitting room: two linen sofas across a round table; bare walls; six console tables (two in the arcade with lamps, two along each side wall) with 18 standing photos of Ronan; a three-arch arcade onto the terrace; two windows onto the courtyard |
| Reading room | −13..0 × +7..+14 | 4.2 m | Essay plates; the Substack card; **a two-arch arcade to the terrace and the sea** and three tall windows north; an arch through to the screening room |
| Screening room | 0..+13 × +7..+14 | 4.2 m | Charcoal walls; 4.8 × 2.7 m screen on the east wall showing the YouTube channel page (tap a tile to play it); a sofa facing it across a coffee table with the remote, whose play button starts the latest video; 6 recent videos; one small shuttered window north |
| Athletics | −13..0 × −14..−7 | 4.2 m | A gym wall on the piers between two tall south windows (upright barbells between two columns of bumper plates on pegs), a basketball rack and two pairs of skis hung upright on the spine with boots below; two windsurfing photos on the courtyard wall with two windsurf boards leaning between them; **a two-arch arcade to the terrace and the sea**; an arch through to the workshop |
| Workshop | 0..+13 × −14..−7 | 4.2 m | A desk and computer against the courtyard wall: tap it and a desktop opens with Rontext, Quick Add Calendar and MacroFlow as apps (each a framed preview of its site); a kitchen in the north-east corner: a counter under shelves, spice racks, knives and hanging pans on the east wall, and a long stone island with a five-burner hob and stools; a curved bar round the south-east corner (oak front, stone top, foot rail) with five leather stools and a back bar of bottles on shelves; GitHub plaque on the north wall over the island; two windows south, one east |
| Sea terrace | −24..−13 × −14..+14 | open | Flagstones, a whitewashed parapet west and north, a taller wind wall south with the windsurfing plate and a masonry bench against it, a tall reed pergola over the half nearest the living room (the rest open sky) |

The rooms are bare: the museum content is flat on the walls and the
discoveries sit on window sills. Furniture comes later.

Openings:
- Every opening is a round arch 3 m high: doorways 3 m wide, the arcade's arches 2.6–3 m on square whitewashed piers.
- The courtyard is the hub: each of the six rooms around it has its own arch onto it; two more through the spine join reading to screening and athletics to the workshop; the portico opens east to the path; the whole west side is an arcade onto the terrace (three arches on the living room, two each on reading and athletics).
- The entrance is centred on the building's axis, so the sunset reads straight through the portico, the courtyard and the living room.

Windows (`windows` in `layout.ts`): a hole from sill to head, glazed, with a
timber frame, a white sill through the wall and Aegean-blue shutters folded
open on the outer face. Not walkable, so collision ignores them.

Outside:
- A bay with a seawall, and dunes rising to the east.
- A shell path that runs north–south at X +46, then turns west at Z 0 toward the door.
- Mile markers 24, 25, and 26; the finish line at X +15.

Placement:
- **Spawn point:** (+44, 0), eye height 1.6 m, facing west, looking 3° down.
- **Sun:** azimuth 270°. The visible disc sits at 4.5°; the shadow-casting light sits at 11°, colour #FFC48A.

### Discoveries (10)

- **Athletics:** medal on a window sill; chalk bowl in the corner.
- **Workshop:** workbench note and the guest book with four entries, on the two south sills.
- **Reading room:** paperback on the middle north sill.
- **Screening room:** film canister below the screen.
- **Entry portico:** glove on the sill beside the door.
- **Outside:** stepping on the finish line.
- **Front door:** a signature on the back of the open door leaf.

A counter reads "3 of 9 found" and persists for each visitor. A hint appears after 3 finds or 2 minutes. When all nine are found, the living-room lights come up for "closing time" and a new label appears.

## The island (revision of 2026-09-22)

Ronan's references (Paros and Milos villas: `Inspo/`, not committed) moved the
setting from a flat shore to a Cycladic cove. Everything below is data-driven
and lives in `src/world/terrain/height.ts` (the ground), `src/world/look.ts`
(colours) and `src/world/layout.ts` (courtyard props).

- **Ground.** A pure height field. The villa sits on a level gravel terrace
  (Y 0) cut into a hillside. The arrival walks *down* to it: the spawn at
  X +44 is about 4 m up, and the hills keep rising east and to both sides to
  close the cove. West of the sea wall the shore steps down over rock to the
  water at −2.4 m. A rocky headland rises to the north-west and a far
  coastline sits across the bay inside the fog. The camera, the props and
  the vegetation all read the same function, `groundHeight(x, z)`.
- **Vegetation and rock.** Instanced, placed by noise, deterministic:
  boulders on the shore and steep ground, phrygana scrub, dry grass and an
  olive grove. All low-poly and built in `src/world/build/flora.ts`; nothing
  is loaded from disk.
- **The villa.** The perimeter walls are dry-stacked stone (a procedural,
  tileable canvas texture with world-space UVs, `src/world/build/textures.ts`)
  faced with white plaster inside. Thin white roof slabs overhang the walls;
  the living room stands a step taller than the rooms around it, so the roofs
  read as stepped Cycladic cubes, and the courtyard walls are whitewashed.
  A deep porch on stone piers marks the entrance, where an arched stone
  portal stands proud of the façade with a pair of Aegean-blue plank doors
  open against it; bougainvillea spills over the porch roof and climbs the
  pergola. Openings marked `arch` in `layout.ts` are round-topped (the
  entrance and every arch onto the courtyard). Windows are small and
  shuttered except the north band of the reading and athletics rooms, which
  look over the bay. The terrace and the courtyard are paved in grey flags
  with white joints; the terrace has a whitewashed parapet and a masonry
  bench, and its pergola is timber with a layer of reed canes on top. Inside,
  rooms with `ceilingStyle: "beams"` (all but the screening room) get dark
  timber beams across the short span under a reed layer, lit by pendants on
  cords; the screening room keeps its flat white ceiling. The
  interior self-light (`look.interior.ambient`) is low so the plaster
  actually shades.
- **Courtyard.** Two round dry-stone planters with old olives flank the path
  to the door, low white walls run out from the façade corners and stone
  retaining walls hold the hillside at the terrace edges. These are props in
  `layout.ts`; grounded shapes take their height from the terrain.
- **Jetty.** A greyed-timber jetty on posts runs west from a break in the
  sea wall beside the south terrace wall, ramping down from the gravel and
  out over the bay, with a small sailboat moored along its end. It is data
  in `layout.ts` (`DOCK`, `BOAT`), built by `src/world/build/dock.ts`, and
  the deck is walkable ground (`walkHeight`, `canStand`). There is no rail:
  a step off the side or the end is a fall into the water, a few seconds
  afloat looking about, and a return to the landward end facing out.
- **Atmosphere.** Deep blue-teal bay, a golden horizon toward the sun that
  turns pale grey-blue away from it, and a warmer, longer fog. The debug
  panel (`?debug`) binds every new colour and the hill scale.

Budget note: about 420 k triangles on the high tier, most of it scrub and
grass, which the tier governor thins first.

## Architecture

### Stack

| Role | Packages (exact current versions) |
|---|---|
| App | next 16.3.5 · react / react-dom 19.2.8 (pinned so npm resolves; the App Router runs Next's bundled React) · tailwindcss + @tailwindcss/postcss 4.3.3 · lucide-react 1.47.0 |
| 3D | three 0.186.0 and @types/three 0.186.0, pinned exactly. Loaded from `three/addons`: KTX2Loader, GLTFLoader + MeshoptDecoder, EffectComposer, GTAOPass, OutputPass |
| State / data | zustand 5.0.15 (a plain store the engine and React share) · fast-xml-parser 5.11.1 |
| Analytics | none (removed 2026-09-25 to keep `/` under its JS budget) |
| Asset tooling (dev) | sharp 0.35.4 · @gltf-transform/cli, core, functions, extensions 4.5.0 · meshoptimizer 1.2.0 · ktx2-encoder 0.6.0 · tsx 4.23.15 |
| Debug (lazy chunk) | lil-gui 0.21.0 · stats-gl 4.2.3 |
| Quality (dev) | typescript 5 · eslint 9 + eslint-config-next 16.3.5 · vitest 5.0.1 + vite 8.3.0 · @types/node 24 · @playwright/test 1.63.0 · @axe-core/playwright 4.13.0 |
| Not used | @react-three/*, postprocessing, n8ao, maath, troika-three-text, @base-ui/react, detect-gpu, GSAP, Motion, Theatre.js, physics engines, service worker |

Conventions come from `~/Software/Rontext/web`: npm, `src/`, the `@/*` import alias, and its ESLint, TypeScript, and PostCSS configs. Keep Next's AGENTS.md rules, and read the docs under `node_modules/next/dist/docs/` before relying on any Next API.

### SSR and hydration

- **Routes:**
  - `/` is the entrance plus the world.
  - `/w/[id]` uses the same shell, but that work's label is the server-rendered main content and the world glides to the work.
  - `/catalogue` is the full index.
  - Plus `/media/*`, `/api/revalidate`, the OG images, and the sitemap and robots files.
- **Server components by default.** The only client components on `/`:
  - `ArrivalStage`: poster, canvas host, scroll link, capability check.
  - `SubscribeLink`.
  - `WorldUI`: the HUD and dialogs, loaded with the engine.
- **Pages stay static.** `export const revalidate = 3600` regenerates them hourly. Nothing reads headers or cookies. In-app-browser detection happens on the client after hydration; the server renders the plain https Subscribe link.
- **No flash before hydration.** An inline `<head>` script sets `data-webgl`, `data-motion`, and `data-save` on `<html suppressHydrationWarning>`. CSS uses them to choose the poster or the canvas and to decide whether scrolling is linked to the camera. This avoids layout flash and hydration mismatches.
- **Engine loading:**
  1. After the LCP, on `requestIdleCallback`, and only on capable devices without Save-Data, run `import('@/world/engine')` (a separate chunk).
  2. Full probe: a WebGL2 context with `failIfMajorPerformanceCaveat`, `MAX_TEXTURE_SIZE` of at least 4096, the supported compressed-texture formats, and the MSAA sample count.
  3. Benchmark, then load the arrival assets, then crossfade from the poster to the canvas.
- **World mode:**
  - The page content gets `inert`, restored on exit.
  - The canvas is `position: fixed; inset: 0; height: 100lvh`, so the iOS URL bar never forces a framebuffer resize.
  - `touch-action: none` applies only in world mode.
- **Deep links:** `#id` and `/w/[id]` are resolved after mount. `/`, `/w/[id]`, and `/catalogue` all build from one `lib/content.ts`.

### Engine (plain three.js)

- **Interface:** `createWorld(canvas, data, opts)` returns `{ setArrivalProgress(p), enterWalk(), goTo(id), pause(), resume(), dispose() }`.
- **One rAF loop.** State lives in a `zustand/vanilla` store; React reads it with `useStore` through selectors, so there are no 60 fps re-renders.
- **Renderer:**
  - `alpha: false` and `stencil: false`.
  - `antialias` on the medium and high tiers.
  - `powerPreference: 'high-performance'` only on the high tier.
  - `preserveDrawingBuffer` only in test and capture modes.
  - `NeutralToneMapping` and `PCFShadowMap`.
- **Builders:** pure functions that turn `layout.ts` into geometry merged per room and material, instanced where repeated. Hot reload recreates the world.
- **Picking:** raycasting only against the list of art and discovery objects. Floor taps use ray–plane maths. Shaders are precompiled with `compileAsync`.

### Movement, scroll, and animation

- **Arrival:** the scroll progress of the entrance sections maps to a position on a CatmullRom spline from the spawn point to the door. The camera eases toward it (λ ≈ 6), reading `scrollY` inside the render loop rather than doing work in scroll handlers.
- **Walk mode:**
  - **Desktop:**
    - WASD or the arrow keys to move, Q/E to turn, Shift to walk faster.
    - Drag to look.
    - Click to walk somewhere or select a piece.
    - Mouse wheel or trackpad: vertical walks, horizontal turns.
    - N/P step to the next/previous piece; Esc goes back.
  - **Phones:**
    - Drag to look.
    - Tap the floor to walk there (A* pathfinding).
    - Tap a piece to glide to it.
    - No gyro, no pinch.
- **Feel:**
  - Eye height 1.6 m.
  - Speeds of 6.75 m/s (Shift 11.25, tap-to-walk 6.75).
  - 55° vertical field of view, kept at least 42° horizontal on portrait screens.
  - No head bob.
- **Collision:** a 0.3 m circle that slides along wall segments, moving in small sub-steps. A* runs on a 0.25 m grid with line-of-sight smoothing. All of it is pure and unit-tested.
- **Glides:**
  - Follow the A* path, smoothed into a CatmullRomCurve3, with ease-in-out along its length.
  - The camera turns toward the piece with a quaternion slerp.
  - Duration scales with distance (1.2–3.5 s).
  - Any input cancels a glide immediately.
- **Everything smooths with `THREE.MathUtils.damp`,** so it runs the same at 60 or 120 Hz. Nothing is allocated per frame.
- **Polish:**
  - Exposure eases per room (~0.5 s): bright deck, dim screening room.
  - The label panel slides in as a glide lands.
  - Found discoveries give a soft glint.
  - "Closing time" is a 4 s lighting tween.
  - HUD motion is CSS only: opacity and transform, 180–320 ms, ease-out.
- **Reduced motion:** glides become 150 ms crossfades, ambient motion runs at half speed, exposure doesn't ease, and scrolling isn't linked to the camera.

### Choosing the quality tier at runtime

1. **Starting guess,** before any WebGL, first match wins:
   - the `?tier=` override
   - a tier saved from an earlier visit (localStorage, 30 days)
   - a coarse pointer (touch) → medium
   - Chromium reporting `deviceMemory` ≤ 4 or ≤ 4 cores → low
   - Save-Data → low
   - otherwise → high
2. **Probe:** WebGL2 without a major performance caveat, texture size, the best KTX2 target (ASTC, BC7, ETC2, or S3TC), and MSAA. If the probe fails, the visitor gets the page only.
3. **Warm-up benchmark, hidden behind the poster:**
   - After shaders compile and textures upload, render the arrival view about 60 times at the guessed tier and ignore the first 15 frames.
   - If the 90th-percentile frame interval is more than 1.4× the display's refresh interval (measured from rAF), drop one tier and measure once more.
   - Takes about 1 s.
4. **Runtime governor:** checks 2 s windows of frame times.
   - After two missed windows in a row it drops post-processing, then grass density, then shadow map size, and only then the pixel ratio by 0.25 down to the tier's floor (1.5 on high); it steps back up in the reverse order, resolution first. Resolution comes last because it softens every window frame and door plank on screen, and the frames that miss are the ones where the visitor is moving — dropping it first made the world blur whenever they walked. A miss is the 90th percentile frame interval above 1.25× the target; where the window is too sparse for a p90 to mean more than "the worst frame" — a slow device, not a noisy one — the median decides instead, so the governor still acts below 10 fps.
   - It steps back up after a clean run, three times at most, each step costing longer than the last: 10 s of clean frames, then 20 s, then 40 s. A brief stall no longer costs the rest of the session.
   - It renders at 30 fps after 4 s of idle and stops while an overlay is open or the tab is hidden. Frames it slowed down itself are never sampled, so standing still cannot read as dropped frames.
5. **Save the final tier.** Report it as an analytics event if the Vercel plan includes custom events.

| | Low | Medium | High |
|---|---|---|---|
| Max pixel ratio | 1.0 | 1.5 | 2.0 |
| Post-processing | none | built-in anti-aliasing only | anti-aliasing + GTAO (only if M3 shows it earns its cost) |
| Shadow map (computed once) | 1024² | 2048² | 4096² |
| Photo texture size | KTX2 512 | KTX2 1024 | KTX2 1024 (2048 for hero pieces) |
| Draw calls / triangles | ≤100 / 150k | ≤150 / 300k | ≤250 / 800k |
| GPU texture memory | ≤48 MB | ≤96 MB | ≤256 MB |
| Target | 30 fps | 50–60 fps | 60 fps |

**Payload budgets:**

| What | Limit |
|---|---|
| JavaScript for `/` | ≤140 KB gzipped |
| Engine chunk (three alone is ≈194 KB gzipped, measured) | ≤320 KB gzipped |
| Assets for the arrival, excluding the poster | ≤1.5 MB |
| KTX2 decoder (≈260 KB) | loaded after the arrival is interactive |
| LCP (the poster) | ≤1.5 s |
| Scene live on a mid-range phone over 4G | ≤4 s |
| iPhone memory | under about 250 MB |

### Asset pipeline

| Asset | Source | Output | How it loads |
|---|---|---|---|
| Architecture | `layout.ts` | Generated in code, merged per room and material | None needed |
| Simple props (bar and plates, bench, drawers, books, canister, medal, bowl) | Code: lathe, extrude, box | Flat materials | None needed |
| Organic props (glove, plants) | CC0 files in `assets/models/` | `npm run models` runs gltf-transform: dedup, prune, weld, simplify to a triangle budget per prop, resize textures to ≤1024, KTX2 through ktx2-encoder's gltf-transform plugin, then meshopt. Result: `public/models/*.glb` | GLTFLoader + MeshoptDecoder + KTX2Loader |
| Photos | `photos/originals/` (gitignored; HEIC converted with macOS `sips`) | `npm run photos` uses sharp to rotate, convert to sRGB, and strip metadata including GPS. It writes KTX2 ETC1S at 512 and 1024 px with mipmaps (sRGB, zstd) for the walls, plus 2048 px for works marked `hero` in `site.ts` (the high tier hangs it; skipped when the original is smaller); AVIF and WebP at 640, 1280, and 2048 px for the HTML pages; a 1200 px JPEG for link previews; and a manifest with dimensions, dominant colour, and a placeholder. Filenames are content-hashed | KTX2Loader in the world; `<picture>` in the HTML |
| Video and essay thumbnails | YouTube and Substack feeds | `/media/*` route handlers make WebP at request time. There are too few, and they change too often, to encode as KTX2 | TextureLoader |
| Surface detail (water ripples, plaster grain) | Shader noise | Nothing to download | None needed |
| In-world text | The site's fonts, after `document.fonts.load` | Canvas textures, one atlas of plaques per room | CanvasTexture |
| Poster and link-preview image | The live scene | `npm run capture` uses Playwright with a GPU-backed Chrome to render the arrival from a fixed position and writes AVIF and WebP at 640–2560 px plus the link-preview JPEG. Re-run whenever the look changes; the output is committed | `<picture>` (the LCP element) |
| Audio | One shore loop, ≤300 KB (Opus or AAC) | — | Starts muted |

- A postinstall script copies the KTX2 transcoder into `public/basis/`.
- `scripts/check-budgets.ts` runs in CI and fails the build when an asset class, the arrival payload, or the total photo set goes over budget.
- **M1 quality test:** three sample photos encoded as ETC1S, as UASTC, and as WebP, compared side by side through the debug panel before the formats are locked in.

### Dev tooling for tuning the look

- **`?debug`** loads a lazy chunk. It works on a phone too, for tuning on the device.
  - A lil-gui panel bound to `src/world/look.ts`: sky, sun, fog, exposure, materials, and tier overrides. A "Copy look" button produces text to paste straight back into `look.ts`.
  - stats-gl: FPS, plus CPU and GPU time where the browser supports timer queries.
  - `renderer.info` counts and an estimate of texture memory.
  - Camera bookmarks (`?cam=arrival|living|courtyard|deck|…`), frozen time (`?t=`), a forced tier (`?tier=`), and a capture mode.
- **`window.__rh` hooks,** available outside production or with `?test`: `ready()`, `step(ms)`, `stats()`, `teleport()`, `walkTo()`, `select()`, `tour()`, `found()`.
- **Spector.js** (a browser extension, not a dependency) for inspecting single frames.

### Testing, including headless WebGL

- **Unit tests (vitest, Node):**
  - Layout validity: walls close, doors line up, slots fit.
  - Collision: no wall penetration across 10,000 random moves.
  - A*: every room reachable, no path crossing a wall.
  - Tier choice, against fixed inputs.
  - Feed parsing, against saved samples that include Shorts and redirects.
  - Content integrity: slots, manifest entries, alt text, and catalogue parity.
- **End-to-end tests (Playwright):** projects `desktop-chromium`, `mobile-chromium` (touch emulation), and `webkit` (a smoke test of layout and hydration).
  - **WebGL in CI (GitHub Actions, Linux):**
    - Chromium with the SwiftShader software renderer turned on explicitly (`--use-angle=swiftshader --enable-unsafe-swiftshader`).
    - `?test=1` makes runs repeatable: fixed time, seeded randomness, pixel ratio 1, the low tier, the capability check bypassed, and frames stepped manually with `__rh.step`.
    - Tests check engine state and the per-room `renderer.info` budgets, not pixels. They also check the reported renderer string, so a silent fallback can't pass unnoticed.
  - **No-WebGL path:** with `--disable-3d-apis`, the entrance is complete and the engine chunk is never requested.
  - **Budgets:** JavaScript transferred on `/`, from resource timing, plus the asset-budget script.
  - **Accessibility:** axe on `/`, `/catalogue`, `/w/[id]`, and with each dialog open.
- **Visual snapshots, on the Mac only:** installed Chrome in the new headless mode with ANGLE on Metal (real GPU). `toHaveScreenshot` at each camera bookmark and tier, with a tolerance. Baselines are committed but not run in CI, because pixels differ between GPUs.
- **Real WebKit and devices:**
  - Safari in the iOS Simulator (through the simulator tools) for touch, layout, and WebKit's WebGL.
  - A real iPhone, and Instagram's in-app browser, for performance and memory (Safari Web Inspector).
  - Android through `chrome://inspect`.
- **CI:** lint, typecheck, vitest, and the Chromium/SwiftShader Playwright run. Vercel builds the previews.

### Feeds, media, SEO, analytics (unchanged in substance)

- **Feeds:** YouTube and Substack RSS through `fetch` with `next: { revalidate: 3600, tags }` and a 6 s timeout.
  - Cache Components stays off.
  - `POST /api/revalidate` (bearer `REVALIDATE_SECRET`) calls `revalidateTag(tag, 'max')`.
  - If a feed fails during the build, the build uses a snapshot; if it fails at runtime, the last good page stays up.
  - The latest video is the newest one that isn't a Short.
- **Same-origin images:** `/media/yt/[id]` (only allowlisted IDs, 16:9 WebP) and `/media/essay/[slug]`, both cached on the CDN with `s-maxage`.
- **SEO:**
  - `/`, `/w/[id]`, and `/catalogue` are real, server-rendered text.
  - `metadataBase` comes from `VERCEL_PROJECT_PRODUCTION_URL`.
  - JSON-LD `Person` (with `sameAs` for all six channels) plus `WebSite`.
  - Each work gets its own link-preview image through `ImageResponse`.
  - The sitemap includes `/w/*`.
- **Analytics:** none. Vercel Web Analytics and Speed Insights were removed on 2026-09-25: with them, the JS for `/` was 144.5 KB gzipped against its 140 KB budget.
- **Subscribe in in-app browsers:** on the client, upgrade the link to an `intent://` link on Android and a `vnd.youtube://` link on iOS, falling back to https.

### Key files (`~/Software/ronanhussar.com`)

```
AGENTS.md, CLAUDE.md             Next's agent rules + project rules (units, layout.ts is the source of truth, pinned versions, how to add content)
.claude/launch.json              dev server for preview_start
.github/workflows/ci.yml         lint, typecheck, vitest, Playwright (SwiftShader)
assets/models/                   CC0 model sources; photos/originals/ (gitignored)
scripts/photos.mts, models.ts, capture.ts, feeds-snapshot.ts, check-budgets.ts, copy-basis.mjs
src/content/site.ts              ← the file Ronan edits (profile, channels, works, discoveries, books, the about book)
src/content/types.ts, photos.generated.json, feeds.snapshot.json
src/app/layout.tsx               fonts, metadata, JSON-LD, the pre-hydration flags script
src/app/page.tsx                 entrance + <ArrivalStage/>; revalidate = 3600
src/app/w/[id]/page.tsx          permalink (generateStaticParams + generateMetadata + opengraph-image)
src/app/catalogue/page.tsx, media/yt/[id]/route.ts, media/essay/[slug]/route.ts, api/revalidate/route.ts
src/components/                  arrival-stage, world-ui (hud, label-dialog, video-dialog, map), subscribe-link, picture
src/lib/                         content.ts, feeds/*, store.ts, capabilities.ts, tier.ts, in-app-browser.ts
src/world/engine.ts              createWorld(): renderer, loop, governor, test hooks
src/world/layout.ts              the building as data;  src/world/look.ts  tunable visual constants
src/world/build/                 architecture, props, text (canvas atlases)
src/world/{sky,water,terrain,lighting,art,player,discoveries,post,audio,debug}/
tests/unit, tests/e2e, tests/visual (Mac only)
```

## Milestones

Each milestone ends with something to react to on a private preview.

**M1: Greybox and foundations**
- Build:
  - Scaffold the project and write `layout.ts`.
  - The engine skeleton with controls, collision, and A*.
  - The tier guess, benchmark, and governor.
  - The debug panel and `?test` mode.
  - The Playwright SwiftShader smoke test running in CI.
  - The KTX2 encode-and-load test with the three-photo format comparison.
  - A private repo and a Vercel project.
- You react to: scale, speed, and look sensitivity on your laptop, your phone, and inside Instagram.

**M2: The page and the arrival**
- Build:
  - The server-rendered entrance and scroll-to-walk over a greybox poster.
  - `/catalogue` and `/w/[id]`.
  - Feeds, the media routes, metadata, analytics, and the in-app Subscribe links.
- You react to: the copy and voice, and how the arrival feels.

**M3: Golden hour**
- Build:
  - Tune `look.ts` with the panel, and three sky variants.
  - Water, grass, glass, and the exposure easing.
  - Tiers tuned on real devices, and the first real poster captured.
- Decide: GTAO, and whether to bake the lighting.
- You react to: the first five seconds. Pick a sky.

**M4: Art on the walls**
- Build:
  - The photo pipeline at full scale, slots and frames, and the plaque atlases.
  - Per-room texture residency.
  - Every room's content, the book on the portico stand, the label dialog, the tour, and the map.
- You react to: the hang and the labels.

**M5: Discoveries and polish**
- Build:
  - The ten discoveries, the hints, and the finale.
  - Sound.
  - The organic props through the model pipeline.
  - Accessibility passes, the in-app browser test matrix, and a performance pass.
  - The final poster and link-preview images.
- You react to: the whole walk.

**M6: The reveal**
- Make the repo public.
- Point the domain at Vercel with the fast DNS path: at GoDaddy, set the `@` A record to Vercel's IP, delete 13.248.243.5, and CNAME `www` to Vercel. The records have a 1-hour TTL.
- Set up Search Console and write the README.

## What I need from you

- **By M2:**
  - Links for YouTube, Substack, X, Instagram, and LinkedIn.
  - Bio notes: what people should remember, and a surprising fact.
  - ~~A brain-dump of accomplishments for the chronology.~~ Replaced by the open book in the portico (`site.about`), written from Ronan's Drive; he checks the wording.
  - Whether MacroFlow's label should say "local AI model" (the website) or Claude (GitHub).
  - Whether Jarvis, QOBRA, or Arwen Menu App belong on the site.
  - An email address to show, if any.
- **By M4:**
  - 20–60 photos.
  - Race results and PRs.
  - Windsurfing notes.
  - Whether exact numbers can be public.
  - Approval of the label voice.

## Deployment

- **Vercel:**
  - Team "MacroFlow" (`jobs90-legacy-1583s-projects`), project `ronanhussar`, Node 24, Fluid Compute defaults, no `vercel.ts`.
  - One environment variable: `REVALIDATE_SECRET`.
  - Standard Deployment Protection stays on until launch. Phone and in-app browser tests use a shareable or bypass link.
- **GitHub:** `rhussar/ronanhussar.com`, private until M6. Original photos are never committed.
- **DNS:** the fast path at launch, as described in M6. Moving the nameservers to Vercel is optional and can happen later.

## Top risks

1. **Performance and memory inside in-app browsers:** tiers, KTX2, hard budgets, and real devices tested from M1 onward.
2. **The first five seconds look amateurish:** a dedicated look milestone, the debug panel, sky variants, and a Blender bake in reserve.
3. **ktx2-encoder turns out immature:** the M1 test, with `toktx` as the fallback.
4. **Scroll-linked arrival on iOS (URL bar, momentum scrolling):** a canvas sized with `lvh`, scroll read inside the render loop, and device testing in M2.
5. **Unreliable feeds:** hourly regeneration keeps the last good page, plus the build-time snapshot.
6. **Scope creep:** a fixed room list, ten discoveries, and a post-launch backlog.
