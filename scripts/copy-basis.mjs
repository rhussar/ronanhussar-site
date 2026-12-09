// Copies the KTX2 (Basis Universal) transcoder from three into public/basis/
// so KTX2Loader can fetch it same-origin. Runs on postinstall.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// three's "exports" map hides package.json, so resolve by path.
const src = join(process.cwd(), "node_modules/three/examples/jsm/libs/basis");
const dst = join(process.cwd(), "public/basis");
if (!existsSync(src)) {
  console.log("[copy-basis] three not installed yet; skipping");
  process.exit(0);
}
mkdirSync(dst, { recursive: true });
for (const f of ["basis_transcoder.js", "basis_transcoder.wasm"]) {
  copyFileSync(join(src, f), join(dst, f));
}
console.log("[copy-basis] transcoder copied to public/basis/");
