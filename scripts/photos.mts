/**
 * npm run photos
 *
 * Reads photos/originals/ (gitignored; HEIC converted with macOS `sips`
 * first), then for each image: auto-rotate, convert to sRGB, strip metadata
 * including GPS, and write
 *   - KTX2 ETC1S at 512 and 1024 px with mipmaps (sRGB) for the walls, plus
 *     2048 px for the works `site.ts` marks `hero` (the high tier hangs it),
 *   - AVIF and WebP at 640, 1280 and 2048 px for the HTML pages,
 *   - a 1200 px JPEG for link previews,
 *   - src/content/photos.generated.json with dimensions, dominant colour and
 *     a tiny placeholder. File names are content-hashed.
 *
 * Usage: npm run photos [-- --uastc] [-- --only=name]
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile, stat } from "node:fs/promises";
import { join, parse } from "node:path";
import sharp from "sharp";
import { encodeToKTX2 } from "ktx2-encoder";
import type { PhotoManifest, PhotoManifestEntry } from "../src/content/types";
import { site } from "../src/content/site";

const ROOT = process.cwd();
const SRC = join(ROOT, "photos/originals");
const OUT = join(ROOT, "public/photos");
const MANIFEST = join(ROOT, "src/content/photos.generated.json");
const HTML_SIZES = [640, 1280, 2048];
const KTX2_SIZES = [512, 1024];
/** Hero pieces get one more wall size; the high tier picks it (see TIERS in src/lib/tier.ts). */
const HERO_KTX2_SIZE = 2048;
const heroKeys = new Set(site.works.filter((w) => w.hero && w.photo).map((w) => w.photo!));
const args = new Set(process.argv.slice(2));
const uastc = args.has("--uastc");
const only = [...args].find((a) => a.startsWith("--only="))?.slice(7);

async function exists(p: string) {
  return stat(p).then(() => true, () => false);
}

async function main() {
  if (!(await exists(SRC))) {
    console.log(`No ${SRC}; nothing to do.`);
    return;
  }
  await mkdir(OUT, { recursive: true });
  const files = (await readdir(SRC)).filter((f) => /\.(jpe?g|png|webp|tiff?)$/i.test(f)).sort();
  const manifest: PhotoManifest = (await exists(MANIFEST)) ? JSON.parse(await readFile(MANIFEST, "utf8")) : {};
  for (const file of files) {
    const key = parse(file).name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    if (only && key !== only) continue;
    const input = await readFile(join(SRC, file));
    const hash = createHash("sha256").update(input).digest("hex").slice(0, 12);
    const ktx2Sizes = heroKeys.has(key) ? [...KTX2_SIZES, HERO_KTX2_SIZE] : KTX2_SIZES;
    const largest = ktx2Sizes[ktx2Sizes.length - 1]!;
    if (manifest[key]?.hash === hash && (await exists(join(OUT, `${hash}-${largest}.ktx2`)))) {
      console.log(`= ${key} (unchanged)`);
      continue;
    }
    console.log(`+ ${key} → ${hash}`);
    const base = sharp(input).rotate().toColorspace("srgb");
    const meta = await base.metadata();
    const { dominant } = await base.clone().stats();
    const color = `#${[dominant.r, dominant.g, dominant.b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
    const placeholder = `data:image/webp;base64,${(await base.clone().resize(16, 16, { fit: "inside" }).webp({ quality: 40 }).toBuffer()).toString("base64")}`;

    const sizes: number[] = [];
    for (const s of HTML_SIZES) {
      if (s > Math.max(meta.width ?? 0, meta.height ?? 0) && sizes.length) break;
      const resized = base.clone().resize(s, s, { fit: "inside", withoutEnlargement: true });
      await resized.clone().avif({ quality: 55, effort: 4 }).toFile(join(OUT, `${hash}-${s}.avif`));
      await resized.clone().webp({ quality: 80 }).toFile(join(OUT, `${hash}-${s}.webp`));
      sizes.push(s);
    }
    await base.clone().resize(1200, 1200, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toFile(join(OUT, `${hash}-preview.jpg`));

    const ktx2: number[] = [];
    for (const s of ktx2Sizes) {
      // Fit inside s×s, then trim both sides to a multiple of four: block
      // compression (BC7, ETC2, ASTC) needs level 0 on a 4 px grid or the
      // GPU refuses the mip chain and the wall goes black. A hero size larger
      // than the source would only upscale, so it is skipped.
      if (s > KTX2_SIZES[KTX2_SIZES.length - 1]! && s > Math.max(meta.width ?? 0, meta.height ?? 0)) continue;
      // Stored bottom row first: compressed textures upload as-is (three's
      // CompressedTexture has flipY off), and the picture planes' UVs put v 0
      // at the bottom, so an unflipped file would hang upside down.
      const fit = await base.clone().flip().resize(s, s, { fit: "inside", withoutEnlargement: false }).png().toBuffer();
      const fm = await sharp(fit).metadata();
      const w4 = Math.max(4, Math.floor((fm.width ?? s) / 4) * 4), h4 = Math.max(4, Math.floor((fm.height ?? s) / 4) * 4);
      const png = await sharp(fit).resize(w4, h4, { fit: "fill" }).png().toBuffer();
      const data = await encodeToKTX2(new Uint8Array(png), {
        isUASTC: uastc,
        qualityLevel: 255,
        compressionLevel: 2,
        generateMipmap: true,
        isPerceptual: true,
        isSetKTX2SRGBTransferFunc: true,
        needSupercompression: uastc,
        isKTX2File: true,
        imageDecoder: async (buf) => {
          const { data, info } = await sharp(Buffer.from(buf)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          return { data: new Uint8Array(data), width: info.width, height: info.height };
        },
      });
      await writeFile(join(OUT, `${hash}-${s}.ktx2`), data);
      ktx2.push(s);
    }
    const entry: PhotoManifestEntry = {
      hash,
      width: meta.width ?? 0,
      height: meta.height ?? 0,
      color,
      placeholder,
      sizes,
      ktx2,
      preview: `/photos/${hash}-preview.jpg`,
    };
    manifest[key] = entry;
  }
  await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Wrote ${Object.keys(manifest).length} entries to photos.generated.json`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
