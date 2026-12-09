# Ronan Hussar’s 3D portfolio

Walk through a waterfront gallery at sunset and explore the projects and photos inside.

![The entrance to the 3D portfolio gallery at sunset.](docs/media/gallery.png)

## Get started

[![Open the live gallery](docs/media/get-started.svg)](https://ronanhussar.com)

[Browse the catalogue](https://ronanhussar.com/catalogue)

Choose **Walk in**. Use **WASD** or the arrow keys to move and **Q / E** to turn. Walk up to a label to open a project, or pick one directly from the catalogue.

This repository is a public source snapshot. The [design notes](PLAN.md) cover the layout and rendering approach.

## Stack

Next 16 (App Router, static pages regenerated hourly) renders the entrance,
the permalinks (`/w/[id]`) and the catalogue as real HTML. A plain three.js
engine (`src/world/`) draws the pavilion in a separate chunk after the page
has painted. React only renders the page and the HUD.

## Run locally

You’ll need **Node.js 24** with npm. The gallery and catalogue run with the files in this repo.

```bash
git clone https://github.com/rhussar/ronanhussar-site.git
cd ronanhussar-site
npm ci --legacy-peer-deps
npm run dev
```

Open [localhost:3000](http://localhost:3000). Check the port printed in Terminal if 3000 is already in use.

### Development notes

Useful URLs while tuning:

- `/?debug` — lil-gui panel bound to `src/world/look.ts`, stats, camera bookmarks.
- `/?test=1&cam=hall&tier=low` — repeatable render: fixed time, low tier, frames stepped through `window.__rh.step(ms)`.

### Content

Edit `src/content/site.ts`. Put photos in `photos/originals/` (never
committed) and run `npm run photos`. Run `npm test` to check slots, manifest
entries and alt text.

### Checks

```bash
npm run lint && npm run typecheck && npm test && npm run check:budgets
npm run test:e2e        # Playwright: Chromium on SwiftShader, no-WebGL, WebKit smoke
npm run test:visual     # Mac only: Chrome on Metal, screenshot baselines
```

The bundled Fraunces font uses the [SIL Open Font License](licenses/Fraunces-OFL.txt).

## Use a coding agent

<details>
<summary><strong>Show the setup prompt</strong></summary>

```text
Run https://github.com/rhussar/ronanhussar-site locally with Node.js 24.
Follow the README install commands, start the dev server, and check that both the entrance and /catalogue load.
Give me the local URLs and tell me how to stop the server.
Keep this local.
```

</details>
