# Ronan Hussar’s 3D portfolio

A first-person walk through a glass-and-concrete gallery by the water at sunset. The rooms hold projects, photos, and smaller discoveries.

[Walk into the live site](https://ronanhussar.com) · [Browse the catalogue](https://ronanhussar.com/catalogue)

![The entrance to the 3D portfolio gallery at sunset.](docs/media/gallery.png)

1. Choose **Walk in** from the entrance.
2. Use **WASD** or the **arrow keys** to move and **Q / E** to turn.
3. Approach a label to open a project, or use the catalogue to jump straight to it.

This repository is a public source snapshot of the portfolio. See the [design notes](PLAN.md) for the layout, rendering approach, and performance budgets.

## Stack

Next 16 (App Router, static pages regenerated hourly) renders the entrance,
the permalinks (`/w/[id]`) and the catalogue as real HTML. A plain three.js
engine (`src/world/`) draws the pavilion in a separate chunk after the page
has painted. React only renders the page and the HUD.

## Develop

```bash
npm ci --legacy-peer-deps
npm run dev
```

Useful URLs while tuning:

- `/?debug` — lil-gui panel bound to `src/world/look.ts`, stats, camera bookmarks.
- `/?test=1&cam=hall&tier=low` — repeatable render: fixed time, low tier, frames stepped through `window.__rh.step(ms)`.

## Content

Edit `src/content/site.ts`. Put photos in `photos/originals/` (never
committed) and run `npm run photos`. Run `npm test` to check slots, manifest
entries and alt text.

## Checks

```bash
npm run lint && npm run typecheck && npm test && npm run check:budgets
npm run test:e2e        # Playwright: Chromium on SwiftShader, no-WebGL, WebKit smoke
npm run test:visual     # Mac only: Chrome on Metal, screenshot baselines
```

The bundled Fraunces font uses the [SIL Open Font License](licenses/Fraunces-OFL.txt).
