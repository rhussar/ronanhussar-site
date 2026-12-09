import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { GREETING } from "@/components/welcome";

/**
 * The home page's share card is the first screen and nothing more: the
 * greeting over the sky, so a shared link keeps the house a surprise until
 * someone walks in. Works keep their wall-label cards (src/lib/og.ts).
 *
 * The sky is the arrival as it is seen, the gradient of globals.css
 * .welcome-section half-dissolved into the view behind it. The face is the
 * greeting's own, Fraunces SemiBold, read from disk at build time — the
 * image is static, so nothing is fetched when a crawler asks for it.
 */
export const alt = GREETING;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const OUTLINE = "rgba(31,30,28,0.9)";

export default async function Image() {
  const fraunces = await readFile(join(process.cwd(), "src/lib/fonts/Fraunces-SemiBold.woff"));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background:
            "linear-gradient(180deg, #525c8d 0%, #645f8c 36%, #806f87 60%, #9e817d 80%, #bc927a 100%)",
        }}
      >
        <div
          style={{
            fontFamily: "Fraunces",
            fontWeight: 600,
            fontSize: 96,
            letterSpacing: -2,
            color: "#f7f4ee",
            textShadow: `0 1px 0 ${OUTLINE}, 0 -1px 0 ${OUTLINE}, 1px 0 0 ${OUTLINE}, -1px 0 0 ${OUTLINE}, 0 4px 18px rgba(31,30,28,0.35)`,
          }}
        >
          {GREETING}
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Fraunces", data: fraunces, weight: 600, style: "normal" }] },
  );
}
