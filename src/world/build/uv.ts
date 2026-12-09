import * as THREE from "three";

/**
 * Rewrites a geometry's UVs as a world-space planar projection chosen per
 * vertex from its normal, so a tiling texture (the dry-stone courses) runs
 * continuously across merged boxes at a fixed metres-per-tile.
 */
export function worldPlanarUVs(geo: THREE.BufferGeometry, metresPerTile: number): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  const k = 1 / metresPerTile;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    let u: number, v: number;
    if (ny >= nx && ny >= nz) {
      u = x; v = z;
    } else if (nx >= nz) {
      u = z; v = y;
    } else {
      u = x; v = y;
    }
    uv[i * 2] = u * k;
    uv[i * 2 + 1] = v * k;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}
