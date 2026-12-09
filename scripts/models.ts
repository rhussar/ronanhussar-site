/**
 * npm run models
 *
 * For each CC0 source in assets/models/*.glb|gltf: dedup, prune, weld,
 * simplify to a triangle budget, resize textures to ≤1024, KTX2 through
 * ktx2-encoder's gltf-transform plugin, then meshopt. Output: public/models/.
 *
 * Triangle budgets per prop live in BUDGETS below (default 6k).
 */
import { mkdir, readdir } from "node:fs/promises";
import { join, parse } from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, weld, simplify, textureCompress, meshopt, resample } from "@gltf-transform/functions";
import { MeshoptSimplifier, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";
import { ktx2 } from "ktx2-encoder/gltf-transform";

const SRC = join(process.cwd(), "assets/models");
const OUT = join(process.cwd(), "public/models");
const BUDGETS: Record<string, number> = { wetsuit: 8000, glove: 3000, plant: 6000 };

async function main() {
  await mkdir(OUT, { recursive: true });
  const files = (await readdir(SRC).catch(() => [] as string[])).filter((f) => /\.(glb|gltf)$/i.test(f));
  if (files.length === 0) {
    console.log("No models in assets/models/; nothing to do.");
    return;
  }
  await MeshoptSimplifier.ready;
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
  for (const f of files) {
    const name = parse(f).name.toLowerCase();
    const budget = BUDGETS[name] ?? 6000;
    console.log(`+ ${name} (≤${budget} tris)`);
    const doc = await io.read(join(SRC, f));
    const tris = doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute("POSITION")?.getCount() ?? 0) / 3, 0), 0);
    const ratio = Math.min(1, budget / Math.max(1, tris));
    await doc.transform(
      dedup(),
      prune(),
      resample(),
      weld(),
      simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.001 }),
      textureCompress({ encoder: sharp, resize: [1024, 1024], targetFormat: "png" }),
      ktx2({
        isUASTC: false,
        qualityLevel: 160,
        generateMipmap: true,
        isPerceptual: true,
        isSetKTX2SRGBTransferFunc: true,
        isKTX2File: true,
        imageDecoder: async (buf) => {
          const { data, info } = await sharp(Buffer.from(buf)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          return { data: new Uint8Array(data), width: info.width, height: info.height };
        },
      }),
      meshopt({ encoder: MeshoptEncoder, level: "medium" }),
    );
    await io.write(join(OUT, `${name}.glb`), doc);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
