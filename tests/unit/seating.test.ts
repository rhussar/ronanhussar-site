import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildProps } from "@/world/build/props";
import type { MaterialKey } from "@/world/build/materials";
import { collisionPolygons, props, propById } from "@/world/layout";

describe("the workshop bar", () => {
  const lounge = props.filter((p) => p.id.startsWith("bar-"));
  const mats = new Proxy({} as Record<MaterialKey, THREE.Material>, { get: () => new THREE.MeshStandardMaterial() });

  it("builds every piece into real meshes", () => {
    expect(lounge.filter((p) => p.shape === "barstool").length).toBeGreaterThanOrEqual(3);
    const { built } = buildProps(lounge, mats);
    expect(built).toHaveLength(lounge.length);
    for (const b of built) {
      let meshes = 0;
      b.object.traverse((o) => { if (o instanceof THREE.Mesh && o.geometry.attributes.position!.count > 0) meshes++; });
      expect(meshes, b.id).toBeGreaterThan(0);
    }
  });

  it("leaves the guest book on the south sill reachable", () => {
    const book = propById("workshop-guest-book")!;
    const stand: [number, number] = [book.at[0], book.at[2] + 0.5];
    const inside = (poly: [number, number][], [x, z]: [number, number]) => {
      let hit = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, zi] = poly[i]!, [xj, zj] = poly[j]!;
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
      }
      return hit;
    };
    for (const poly of collisionPolygons()) expect(inside(poly, stand)).toBe(false);
  });
});

describe("the screening room seating", () => {
  const seating = props.filter((p) => p.id.startsWith("screening-") && p.shape !== "canister");
  const mats = new Proxy({} as Record<MaterialKey, THREE.Material>, { get: () => new THREE.MeshStandardMaterial() });

  it("is a sofa facing the screen, a table, and the remote on the table", () => {
    expect(seating.map((p) => p.shape).sort()).toEqual(["coffeetable", "remote", "sofa"]);
    const sofa = seating.find((p) => p.shape === "sofa")!, table = seating.find((p) => p.shape === "coffeetable")!, remote = propById("screening-remote")!;
    expect(sofa.yaw).toBe(90); // its front toward +X, the screen's wall
    expect(table.at[0]).toBeGreaterThan(sofa.at[0]);
    expect(Math.hypot(remote.at[0] - table.at[0], remote.at[2] - table.at[2])).toBeLessThan(0.45);
    expect(remote.at[1]).toBeCloseTo(0.4, 2); // the table top
    expect(remote.interactive).toBe(true);
    expect(remote.params?.opens).toBe("remote");
  });

  it("builds every piece into real meshes and gives the remote a pick pad", () => {
    const { built, pickables } = buildProps(seating, mats);
    expect(built).toHaveLength(seating.length);
    for (const b of built) {
      let meshes = 0;
      b.object.traverse((o) => { if (o instanceof THREE.Mesh && o.geometry.attributes.position!.count > 0) meshes++; });
      expect(meshes, b.id).toBeGreaterThan(0);
    }
    expect(pickables.map((o) => o.userData.propId)).toEqual(["screening-remote"]);
    expect(pickables[0]!.getObjectByName("pick:remote")).toBeTruthy();
  });
});
