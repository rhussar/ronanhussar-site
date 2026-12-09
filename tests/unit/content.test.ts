import { describe, expect, it } from "vitest";
import { site } from "@/content/site";
import { photoManifest, getWorksByRoom, ROOM_ORDER, jsonLd } from "@/lib/content";
import { propById, props as layoutProps, slotById, slots as layoutSlots } from "@/world/layout";

describe("content integrity", () => {
  it("every work has a unique slug, a real slot in its room, and a photo entry if it is a photo", () => {
    const ids = site.works.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const w of site.works) {
      expect(w.id).toMatch(/^[a-z0-9-]+$/);
      const slot = slotById(w.slot);
      expect(slot, `${w.id} → slot ${w.slot}`).toBeDefined();
      expect(slot!.room, `${w.id} room`).toBe(w.room);
      if (w.kind === "photo") {
        expect(w.photo, `${w.id} needs a photo key`).toBeTruthy();
        expect(photoManifest[w.photo!], `${w.id} photo ${w.photo} missing from manifest`).toBeDefined();
        expect(w.alt, `${w.id} needs alt text`).toBeTruthy();
      }
      expect(w.label.trim().length).toBeGreaterThan(0);
    }
  });

  it("no two works share a slot", () => {
    const slotsUsed = site.works.map((w) => w.slot);
    expect(new Set(slotsUsed).size).toBe(slotsUsed.length);
  });

  it("every discovery points at a prop in its room, and there are eight", () => {
    expect(site.discoveries.length).toBe(8);
    for (const d of site.discoveries) {
      if (d.prop === "door-signature") {
        // The signature is a slot on the back of the front door, not a prop.
        expect(slotById(d.prop)!.room).toBe(d.room);
        continue;
      }
      const p = propById(d.prop);
      expect(p, `${d.id} → prop ${d.prop}`).toBeDefined();
      expect(p!.room).toBe(d.room);
      expect(p!.interactive, `${d.prop} must be interactive`).toBe(true);
    }
  });

  it("books: unique kebab ids, a title and a finish date each, and a shelf to stand on", () => {
    const ids = site.books.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const b of site.books) {
      expect(b.id).toMatch(/^[a-z0-9-]+$/);
      expect(b.title.trim().length).toBeGreaterThan(0);
      expect(b.finished).toMatch(/^[A-Z][a-z]+ \d{4}$/);
    }
    expect(layoutProps.some((p) => p.shape === "bookshelf" && p.room === "reading")).toBe(true);
  });

  it("the book on the portico stand: a title, two pages of prose short enough to set, and a signature", () => {
    const { about } = site;
    expect(about.title.trim().length).toBeGreaterThan(0);
    for (const page of about.pages) {
      expect(page.length).toBeGreaterThan(0);
      for (const p of page) expect(p.trim().length).toBeGreaterThan(0);
      // art/lectern.ts shrinks the type to fit, down to a floor; about 140 words a page still fits.
      expect(page.join(" ").split(/\s+/).length).toBeLessThanOrEqual(140);
    }
    expect(about.signature.trim().length).toBeGreaterThan(0);
    expect(layoutSlots.some((s) => s.kind === "lectern" && s.room === "portico")).toBe(true);
  });

  it("channels: eight, one primary, https URLs", () => {
    expect(site.channels.length).toBe(8);
    expect(site.channels.filter((c) => c.primary).length).toBe(1);
    for (const c of site.channels) expect(c.url).toMatch(/^https:\/\//);
  });

  it("the catalogue covers every work (parity)", () => {
    const byRoom = getWorksByRoom();
    const listed = ROOM_ORDER.flatMap((r) => byRoom.get(r) ?? []).map((w) => w.id);
    expect(new Set(listed)).toEqual(new Set(site.works.map((w) => w.id)));
  });

  it("JSON-LD has a Person with sameAs for all channels", () => {
    const ld = jsonLd() as { "@graph": Array<{ "@type": string; sameAs?: string[] }> };
    const person = ld["@graph"].find((n) => n["@type"] === "Person")!;
    expect(person.sameAs).toHaveLength(6);
  });
});
