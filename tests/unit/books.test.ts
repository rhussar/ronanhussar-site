import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { site } from "@/content/site";
import { buildBooks } from "@/world/build/books";
import { propById, BOOKSHELF_D } from "@/world/layout";
import { SHELF_BASE, SHELF_PITCH } from "@/world/build/props";

describe("the bookshelf", () => {
  const result = buildBooks(site.books);
  const shelf = propById("reading-bookshelf")!;
  const w = Number(shelf.params!.width), n = Number(shelf.params!.shelves);

  it("shelves every book once, each with its own pick target", () => {
    const targets = result.pickables.map((o) => o.userData.target as string).filter((t) => t !== "bookshelf");
    expect(new Set(targets)).toEqual(new Set(site.books.map((b) => `book:${b.id}`)));
    expect(targets.length).toBe(site.books.length);
    // The spines themselves answer to "bookshelf", so a tap on a filler still opens a book.
    expect(result.pickables.some((o) => o.userData.target === "bookshelf" && o.visible)).toBe(true);
  });

  it("keeps every spine inside the bookcase", () => {
    const box = new THREE.Box3();
    for (const o of result.pickables) {
      if (o.userData.target === "bookshelf") continue;
      box.setFromObject(o);
      expect(box.min.x, o.name).toBeGreaterThanOrEqual(shelf.at[0] - w / 2);
      expect(box.max.x, o.name).toBeLessThanOrEqual(shelf.at[0] + w / 2);
      expect(box.min.y, o.name).toBeGreaterThanOrEqual(SHELF_BASE - 0.02);
      expect(box.max.y, o.name).toBeLessThanOrEqual(SHELF_BASE + n * SHELF_PITCH);
      expect(box.min.z, o.name).toBeGreaterThanOrEqual(shelf.at[2] - BOOKSHELF_D / 2 - 0.02);
    }
  });

  it("merges the spines, fillers included, into one mesh that stays inside the bookcase", () => {
    const meshes = result.group.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.visible);
    expect(meshes.length).toBe(1);
    expect(result.count).toBeGreaterThan(site.books.length);
    const box = new THREE.Box3().setFromObject(meshes[0]!);
    expect(box.min.x).toBeGreaterThanOrEqual(shelf.at[0] - w / 2);
    expect(box.max.x).toBeLessThanOrEqual(shelf.at[0] + w / 2);
    expect(box.min.y).toBeGreaterThanOrEqual(SHELF_BASE - 0.01);
    expect(box.max.y).toBeLessThanOrEqual(SHELF_BASE + n * SHELF_PITCH);
  });
});
