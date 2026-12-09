import * as THREE from "three";
import type { Channel, FeedItem } from "@/content/types";

/**
 * The screening room's big screen: the YouTube channel's home page, drawn
 * onto a canvas the way the real page reads. The banner and avatar are the
 * channel's own (public/yt/, saved from the channel), then the name, handle
 * and video count, the blurb, the links line, a Subscribe button, the tabs,
 * the featured video (the latest long-form one, as a player with its title
 * and description beside it) and a row of the other videos.
 *
 * Every tappable part of the page is a `TvRegion` in the picture's UV
 * space, so the engine can turn a tap on the screen into the thing tapped:
 * the featured player or a tile plays that video, everything else opens
 * the channel. Images arrive after the first draw; the canvas is redrawn as
 * each one lands.
 */

export interface TvRegion {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** "video:<id>" or "channel:youtube". */
  target: string;
}

export interface Tv {
  texture: THREE.CanvasTexture;
  regions: TvRegion[];
  /** The target under a UV on the picture. */
  targetAt(uv: THREE.Vector2): string;
  /** Loads the images and redraws; resolves when all have been tried. */
  load(): Promise<void>;
  dispose(): void;
}

const W = 1280, H = 720;
const CHANNEL_TARGET = "channel:youtube";
const FONT = "system-ui, -apple-system, Roboto, sans-serif";
export const TV_TILES = 6;
export const TV_ASSETS = { banner: "/yt/banner.jpg", avatar: "/yt/avatar.jpg" };

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/** Break text into at most `lines` lines of `max` px, the last one ellipsized. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, lines: number): string[] {
  const words = text.split(" ");
  const out: string[] = [];
  let line = "";
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width <= max) line = t;
    else {
      if (line) out.push(line);
      line = w;
      if (out.length === lines) break;
    }
  }
  if (out.length < lines && line) out.push(line);
  if (out.length > lines || (out.length === lines && ctx.measureText(words.join(" ")).width > max * lines)) {
    out.length = lines;
    out[lines - 1] = ellipsize(ctx, `${out[lines - 1]!} …`, max);
  }
  return out;
}

function ago(iso: string, now = Date.now()): string {
  const days = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000));
  if (days < 1) return "today";
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  if (days < 30) { const w = Math.floor(days / 7); return `${w} week${w === 1 ? "" : "s"} ago`; }
  if (days < 365) { const m = Math.floor(days / 30); return `${m} month${m === 1 ? "" : "s"} ago`; }
  const y = Math.floor(days / 365);
  return `${y} year${y === 1 ? "" : "s"} ago`;
}

/** Draw an image covering a box, cropping the longer side. */
function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

export function buildTv(channel: Channel | undefined, name: string, videos: FeedItem[]): Tv {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const images = new Map<string, HTMLImageElement>();
  const regions: TvRegion[] = [];
  const region = (x: number, y: number, w: number, h: number, target: string) =>
    regions.push({ u0: x / W, u1: (x + w) / W, v0: 1 - (y + h) / H, v1: 1 - y / H, target });

  // The featured video is the latest long-form one; the row holds the rest.
  const featured = videos.find((v) => !v.isShort) ?? videos[0];
  const rest = videos.filter((v) => v !== featured).slice(0, TV_TILES);

  const pad = 44;
  const draw = () => {
    regions.length = 0;
    ctx.fillStyle = "#0f0f0f";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    // The banner, rounded, as the page shows it.
    const bx = pad, by = 16, bw = W - pad * 2, bh = 120;
    ctx.save();
    roundRect(ctx, bx, by, bw, bh, 14);
    ctx.clip();
    const banner = images.get("banner");
    if (banner) cover(ctx, banner, bx, by, bw, bh);
    else {
      ctx.fillStyle = "#2a1d1d";
      ctx.fillRect(bx, by, bw, bh);
    }
    ctx.restore();

    // The avatar, name, handle and count, blurb, links.
    const ax = pad + 52, ay = 226, ar = 52;
    ctx.save();
    ctx.beginPath();
    ctx.arc(ax, ay, ar, 0, Math.PI * 2);
    ctx.clip();
    const avatar = images.get("avatar");
    if (avatar) cover(ctx, avatar, ax - ar, ay - ar, ar * 2, ar * 2);
    else {
      ctx.fillStyle = "#d9a441";
      ctx.fillRect(ax - ar, ay - ar, ar * 2, ar * 2);
      ctx.fillStyle = "#1a1a1a";
      ctx.font = `600 52px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(name.charAt(0).toUpperCase(), ax, ay + 3);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }
    ctx.restore();
    const tx = pad + 132;
    ctx.fillStyle = "#f1f1f1";
    ctx.font = `700 36px ${FONT}`;
    ctx.fillText(name, tx, 202);
    ctx.font = `400 17px ${FONT}`;
    ctx.fillStyle = "#f1f1f1";
    const handle = channel?.handle ?? "";
    ctx.fillText(handle, tx, 232);
    ctx.fillStyle = "#aaaaaa";
    ctx.fillText(`  •  ${videos.length} video${videos.length === 1 ? "" : "s"}`, tx + ctx.measureText(handle).width, 232);
    if (channel?.blurb) {
      ctx.fillStyle = "#aaaaaa";
      ctx.fillText(channel.blurb, tx, 258);
      ctx.fillStyle = "#f1f1f1";
      ctx.fillText(" ...more", tx + ctx.measureText(channel.blurb).width, 258);
    }
    ctx.fillStyle = "#3ea6ff";
    ctx.fillText("⌁ Instagram", tx, 284);
    ctx.fillStyle = "#f1f1f1";
    ctx.fillText(" and 2 more links", tx + ctx.measureText("⌁ Instagram").width, 284);
    // The Subscribe button, where the page puts the visitor's action.
    const sw = 150, sh = 38, sx = tx, sy = 300;
    ctx.fillStyle = "#f1f1f1";
    roundRect(ctx, sx, sy, sw, sh, 20);
    ctx.fill();
    ctx.fillStyle = "#0f0f0f";
    ctx.font = `600 17px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(channel?.cta ?? "Subscribe", sx + sw / 2, sy + sh / 2 + 1);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    // The tabs, Home underlined, and the search glass.
    ctx.font = `500 18px ${FONT}`;
    let x = pad;
    const tabY = 372;
    ["Home", "Videos", "Shorts", "Playlists", "Posts"].forEach((t, i) => {
      ctx.fillStyle = i === 0 ? "#f1f1f1" : "#aaaaaa";
      ctx.fillText(t, x, tabY);
      const tw = ctx.measureText(t).width;
      if (i === 0) ctx.fillRect(x, tabY + 9, tw, 2);
      x += tw + 34;
    });
    ctx.strokeStyle = "#aaaaaa";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + 8, tabY - 8, 7, 0, Math.PI * 2);
    ctx.moveTo(x + 13, tabY - 3);
    ctx.lineTo(x + 19, tabY + 3);
    ctx.stroke();
    ctx.fillStyle = "#272727";
    ctx.fillRect(0, tabY + 12, W, 1);

    // The featured video: a player on the left, its title and description beside it.
    const fy = tabY + 26, fw = 284, fh = 160;
    if (featured) {
      ctx.save();
      roundRect(ctx, pad, fy, fw, fh, 10);
      ctx.clip();
      ctx.fillStyle = "#000";
      ctx.fillRect(pad, fy, fw, fh);
      const img = images.get(featured.id);
      if (img) cover(ctx, img, pad, fy, fw, fh);
      ctx.restore();
      // The play button in the middle of the player.
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      roundRect(ctx, pad + fw / 2 - 34, fy + fh / 2 - 24, 68, 48, 12);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.moveTo(pad + fw / 2 - 9, fy + fh / 2 - 13);
      ctx.lineTo(pad + fw / 2 + 13, fy + fh / 2);
      ctx.lineTo(pad + fw / 2 - 9, fy + fh / 2 + 13);
      ctx.closePath();
      ctx.fill();
      region(pad, fy, fw, fh, `video:${featured.id}`);
      const dx = pad + fw + 28, dmax = W - pad - dx;
      ctx.fillStyle = "#f1f1f1";
      ctx.font = `500 19px ${FONT}`;
      ctx.fillText(ellipsize(ctx, featured.title, dmax), dx, fy + 22);
      ctx.fillStyle = "#aaaaaa";
      ctx.font = `400 15px ${FONT}`;
      ctx.fillText(ago(featured.published), dx, fy + 50);
      ctx.fillStyle = "#f1f1f1";
      ctx.font = `400 16px ${FONT}`;
      const desc = featured.description ?? channel?.blurb ?? "";
      wrap(ctx, desc, dmax, 3).forEach((line, i) => ctx.fillText(line, dx, fy + 80 + i * 23));
      ctx.fillStyle = "#aaaaaa";
      ctx.font = `500 13px ${FONT}`;
      ctx.fillText("READ MORE", dx, fy + fh - 4);
      region(dx, fy, dmax, fh, `video:${featured.id}`);
    } else {
      ctx.fillStyle = "#aaaaaa";
      ctx.font = `400 20px ${FONT}`;
      ctx.fillText("No videos yet.", pad, fy + 30);
    }
    ctx.fillStyle = "#272727";
    ctx.fillRect(pad, fy + fh + 16, W - pad * 2, 1);

    // The Videos row: the rest, small, titles under them.
    const ry = fy + fh + 40;
    ctx.fillStyle = "#f1f1f1";
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText("Videos", pad, ry);
    const tw = 150, th = 84, gap = 14;
    rest.forEach((v, i) => {
      const x0 = pad + i * (tw + gap), y0 = ry + 12;
      ctx.save();
      roundRect(ctx, x0, y0, tw, th, 8);
      ctx.clip();
      ctx.fillStyle = "#222";
      ctx.fillRect(x0, y0, tw, th);
      const img = images.get(v.id);
      if (img) cover(ctx, img, x0, y0, tw, th);
      ctx.restore();
      if (v.isShort) {
        ctx.fillStyle = "rgba(0,0,0,0.75)";
        roundRect(ctx, x0 + tw - 52, y0 + th - 22, 46, 17, 3);
        ctx.fill();
        ctx.fillStyle = "#f1f1f1";
        ctx.font = `600 10px ${FONT}`;
        ctx.fillText("SHORT", x0 + tw - 46, y0 + th - 10);
      }
      ctx.fillStyle = "#f1f1f1";
      ctx.font = `500 13px ${FONT}`;
      ctx.fillText(ellipsize(ctx, v.title, tw), x0, y0 + th + 18);
      region(x0, y0, tw, th + 24, `video:${v.id}`);
    });
    texture.needsUpdate = true;
  };
  draw();

  const fetchImage = (key: string, src: string) =>
    new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => { images.set(key, img); draw(); resolve(); };
      img.onerror = () => resolve();
      img.src = src;
    });

  return {
    texture,
    regions,
    targetAt(uv) {
      for (const r of regions) if (uv.x >= r.u0 && uv.x <= r.u1 && uv.y >= r.v0 && uv.y <= r.v1) return r.target;
      return CHANNEL_TARGET;
    },
    async load() {
      await Promise.all([
        fetchImage("banner", TV_ASSETS.banner),
        fetchImage("avatar", TV_ASSETS.avatar),
        ...[featured, ...rest].filter((v): v is FeedItem => !!v?.thumbnail).map((v) => fetchImage(v.id, v.thumbnail!)),
      ]);
    },
    dispose() {
      texture.dispose();
    },
  };
}
