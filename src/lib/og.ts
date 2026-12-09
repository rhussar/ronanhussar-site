import type { ReactElement } from "react";
import { createElement as h } from "react";

/**
 * A museum wall label as an Open Graph card, for every /w/[id] image. (The
 * home page's card is the welcome screen: src/app/opengraph-image.tsx.)
 * Uses only system fonts so ImageResponse needs no font fetch at request time.
 */
export function ogCard(o: { kicker: string; title: string; meta?: string; body?: string }): ReactElement {
  return h(
    "div",
    {
      style: {
        width: "100%",
        height: "100%",
        display: "flex",
        background: "linear-gradient(160deg, #26417a 0%, #f2a663 70%, #ffd9a0 100%)",
        padding: 56,
        fontFamily: "Georgia, serif",
      },
    },
    h(
      "div",
      {
        style: {
          display: "flex",
          flexDirection: "column",
          background: "#f7f4ee",
          color: "#1f1e1c",
          borderLeft: "10px solid #ffc48a",
          padding: "44px 52px",
          width: "100%",
          height: "100%",
          justifyContent: "center",
          boxShadow: "0 20px 60px rgba(31,30,28,0.25)",
        },
      },
      h("div", { style: { fontSize: 22, letterSpacing: 4, textTransform: "uppercase", color: "#6b675f", fontFamily: "Helvetica, Arial, sans-serif" } }, o.kicker),
      h("div", { style: { fontSize: 76, fontWeight: 700, lineHeight: 1.05, marginTop: 18, letterSpacing: -1 } }, o.title),
      o.meta ? h("div", { style: { fontSize: 30, fontStyle: "italic", color: "#6b675f", marginTop: 14 } }, o.meta) : null,
      o.body
        ? h("div", { style: { fontSize: 28, marginTop: 26, lineHeight: 1.35, fontFamily: "Helvetica, Arial, sans-serif", color: "#3a3835" } }, o.body.length > 180 ? `${o.body.slice(0, 177)}…` : o.body)
        : null,
    ),
  );
}
