import * as THREE from "three";
import type { Channel } from "@/content/types";

/**
 * The banners in the reading room (Leland and Substack): a cloth with a
 * swallowtail hem, drawn onto a canvas in the channel's colours. The notch
 * is transparent, so the material needs `alphaTest`. Tapping one opens the
 * channel card (the engine routes "channel:<id>" to the label dialog).
 */

const W = 704, H = 1024; // 1.1 × 1.6 m
const SANS = "system-ui, -apple-system, Roboto, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";
const NOTCH = 110;

interface Design {
  top: string;
  bottom: string;
  ink: string;
  /** The call-to-action pill's text colour (the pill is `ink`). */
  button: string;
  kicker: string;
  heading: string;
  sub: string;
  lines: string[];
  cta: string;
}

const DESIGNS: Record<string, Design> = {
  leland: {
    top: "#0f6a4e",
    bottom: "#0a4a37",
    ink: "#f4eddb",
    button: "#0b543e",
    kicker: "COACHING ON",
    heading: "Leland",
    sub: "1:1 with Ronan",
    lines: ["Yale MBA Silver Scholar", "College & career coaching"],
    cta: "Book a session  →",
  },
  substack: {
    top: "#e84a00",
    bottom: "#c43a00",
    ink: "#fffaf5",
    button: "#c43a00",
    kicker: "ESSAYS ON",
    heading: "Substack",
    sub: "Ronan's newsletter",
    lines: ["Building, running,", "and what I'm learning"],
    cta: "Subscribe  →",
  },
};

export function buildBanner(channel: Channel): THREE.CanvasTexture {
  const d = DESIGNS[channel.id] ?? { ...DESIGNS.leland!, kicker: "FIND ME ON", heading: channel.label, sub: channel.handle, lines: [], cta: `${channel.cta}  →` };
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;

  // The cloth, with the swallowtail cut from the hem.
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, d.top);
  bg.addColorStop(1, d.bottom);
  g.fillStyle = bg;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(W, 0);
  g.lineTo(W, H);
  g.lineTo(W / 2, H - NOTCH);
  g.lineTo(0, H);
  g.closePath();
  g.fill();

  // A stitched border just inside the edge.
  g.strokeStyle = d.ink;
  g.globalAlpha = 0.55;
  g.lineWidth = 3;
  g.setLineDash([14, 10]);
  const m = 26;
  g.beginPath();
  g.moveTo(m, m);
  g.lineTo(W - m, m);
  g.lineTo(W - m, H - m * 1.6);
  g.lineTo(W / 2, H - NOTCH - m);
  g.lineTo(m, H - m * 1.6);
  g.closePath();
  g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 1;

  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  g.fillStyle = d.ink;

  g.font = `600 30px ${SANS}`;
  spaced(g, d.kicker, W / 2, 150, 8);

  // The heading, shrunk to fit the cloth.
  let size = 168;
  g.font = `700 ${size}px ${SERIF}`;
  while (g.measureText(d.heading).width > W - 170 && size > 60) g.font = `700 ${(size -= 4)}px ${SERIF}`;
  g.fillText(d.heading, W / 2, 320);

  g.fillRect(W / 2 - 90, 372, 180, 3);

  g.font = `600 50px ${SANS}`;
  g.fillText(d.sub, W / 2, 468);

  g.globalAlpha = 0.85;
  g.font = `400 32px ${SANS}`;
  d.lines.forEach((line, i) => g.fillText(line, W / 2, 548 + i * 46));
  g.globalAlpha = 1;

  // The call to action, as a pill.
  const bw = 440, bh = 92, bx = (W - bw) / 2, by = 680;
  g.beginPath();
  g.roundRect(bx, by, bw, bh, bh / 2);
  g.fill();
  g.fillStyle = d.button;
  g.font = `700 38px ${SANS}`;
  g.textBaseline = "middle";
  g.fillText(d.cta, W / 2, by + bh / 2 + 2);

  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Letter-spaced text (canvas `letterSpacing` isn't everywhere yet). */
function spaced(g: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  const chars = [...text];
  const widths = chars.map((ch) => g.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let cx = x - total / 2;
  const align = g.textAlign;
  g.textAlign = "left";
  chars.forEach((ch, i) => {
    g.fillText(ch, cx, y);
    cx += widths[i]! + spacing;
  });
  g.textAlign = align;
}
