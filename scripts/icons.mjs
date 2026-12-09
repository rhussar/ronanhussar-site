/**
 * npm run icons — rasterises src/app/icon.svg (the 🚀) into the two icon
 * files browsers and phones can't take as SVG:
 *
 *   src/app/favicon.ico    16, 32 and 48 px, transparent, for the tab
 *   src/app/apple-icon.png 180 px on the arrival sky, for the home screen
 *                          (iOS fills transparency with black)
 *
 * Next picks all three files up by name and writes the <link> tags.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const APP = join(process.cwd(), "src/app");
const svg = readFileSync(join(APP, "icon.svg"));

const rocket = (size) => sharp(svg, { density: 1200 }).resize(size, size).png().toBuffer();

/** An .ico is a directory of PNGs: 6-byte header, 16 bytes per entry. */
function ico(pngs) {
  const header = Buffer.alloc(6 + 16 * pngs.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  pngs.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    header.writeUInt8(size % 256, e);
    header.writeUInt8(size % 256, e + 1);
    header.writeUInt16LE(1, e + 4); // colour planes
    header.writeUInt16LE(32, e + 6); // bits per pixel
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...pngs.map((p) => p.data)]);
}

const sizes = [16, 32, 48];
const pngs = await Promise.all(sizes.map(async (size) => ({ size, data: await rocket(size) })));
writeFileSync(join(APP, "favicon.ico"), ico(pngs));

// The same sky as the welcome screen and the share card.
const APPLE = 180;
const sky = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${APPLE}" height="${APPLE}">
    <linearGradient id="s" x2="0" y2="1">
      <stop offset="0" stop-color="#525c8d"/><stop offset=".6" stop-color="#806f87"/><stop offset="1" stop-color="#bc927a"/>
    </linearGradient>
    <rect width="100%" height="100%" fill="url(#s)"/>
  </svg>`,
);
const inset = 124;
await sharp(sky)
  .composite([{ input: await rocket(inset), left: (APPLE - inset) / 2, top: (APPLE - inset) / 2 }])
  .png({ compressionLevel: 9 })
  .toFile(join(APP, "apple-icon.png"));

console.log("wrote src/app/favicon.ico and src/app/apple-icon.png");
