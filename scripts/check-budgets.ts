/**
 * npm run check:budgets — runs in CI and fails when an asset class goes over
 * the limits in PLAN.md "Payload budgets".
 */
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";

const ROOT = process.cwd();
const KB = 1024, MB = 1024 * KB;

const BUDGETS = {
  photosTotal: 40 * MB, // the whole processed photo set (all formats)
  ktx2PerPhoto1024: 900 * KB,
  ktx2PerPhoto2048: 3 * MB, // hero pieces only, high tier only
  modelsTotal: 6 * MB,
  audio: 300 * KB,
  posterLargest: 350 * KB,
  basisDecoderGz: 300 * KB,
  arrivalAssets: 1.5 * MB, // poster excluded: basis + models needed for the arrival + audio
  previewEach: 250 * KB, // a site snapshot for the workshop computer
};

async function dirSizes(dir: string, filter: (f: string) => boolean = () => true) {
  const out: Array<{ file: string; size: number }> = [];
  for (const f of await readdir(dir).catch(() => [] as string[])) {
    if (!filter(f)) continue;
    const s = await stat(join(dir, f));
    if (s.isFile()) out.push({ file: f, size: s.size });
  }
  return out;
}

function fmt(n: number) {
  return n >= MB ? `${(n / MB).toFixed(2)} MB` : `${Math.round(n / KB)} KB`;
}

async function main() {
  const failures: string[] = [];
  const check = (label: string, actual: number, limit: number) => {
    const ok = actual <= limit;
    console.log(`${ok ? "ok " : "FAIL"} ${label}: ${fmt(actual)} (limit ${fmt(limit)})`);
    if (!ok) failures.push(label);
  };

  const photos = await dirSizes(join(ROOT, "public/photos"));
  check("photos total", photos.reduce((n, f) => n + f.size, 0), BUDGETS.photosTotal);
  for (const p of photos.filter((f) => f.file.endsWith("-1024.ktx2"))) check(`ktx2 ${p.file}`, p.size, BUDGETS.ktx2PerPhoto1024);
  for (const p of photos.filter((f) => f.file.endsWith("-2048.ktx2"))) check(`ktx2 ${p.file}`, p.size, BUDGETS.ktx2PerPhoto2048);

  const models = await dirSizes(join(ROOT, "public/models"), (f) => f.endsWith(".glb"));
  check("models total", models.reduce((n, f) => n + f.size, 0), BUDGETS.modelsTotal);

  const audio = await dirSizes(join(ROOT, "public/audio"));
  for (const a of audio) check(`audio ${a.file}`, a.size, BUDGETS.audio);

  const poster = await dirSizes(join(ROOT, "public/poster"), (f) => /arrival-\d+\.(avif|webp)$/.test(f));
  const largest = poster.reduce((m, f) => Math.max(m, f.size), 0);
  if (poster.length) check("poster largest", largest, BUDGETS.posterLargest);

  const previews = await dirSizes(join(ROOT, "public/previews"));
  for (const p of previews) check(`preview ${p.file}`, p.size, BUDGETS.previewEach);

  const basisJs = join(ROOT, "public/basis/basis_transcoder.js");
  const basisWasm = join(ROOT, "public/basis/basis_transcoder.wasm");
  try {
    const gz = gzipSync(readFileSync(basisJs)).length + gzipSync(readFileSync(basisWasm)).length;
    check("basis transcoder (gz)", gz, BUDGETS.basisDecoderGz);
  } catch {
    console.log("skip basis transcoder (run npm install)");
  }

  const arrival = models.reduce((n, f) => n + f.size, 0) + audio.reduce((n, f) => n + f.size, 0);
  check("arrival assets (models + audio)", arrival, BUDGETS.arrivalAssets);

  if (failures.length) {
    console.error(`\n${failures.length} budget(s) exceeded.`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
