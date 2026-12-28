import { HFOV, RADIUS, RESOLUTION } from "./constants";
import type { MeshData } from "./types";

export type Volume = {
  resolution: number;
  occupancy: Uint8Array;
  colors: Uint8Array;
  colorCount: Uint8Array;
};

export type Basis = {
  camX: number;
  camY: number;
  camZ: number;
  rx: number;
  ry: number;
  rz: number;
  ux: number;
  uy: number;
  uz: number;
  fx: number;
  fy: number;
  fz: number;
  tan: number;
};

export function createVolume(resolution = RESOLUTION): Volume {
  const count = resolution ** 3;
  const occupancy = new Uint8Array(count);
  occupancy.fill(1);
  return {
    resolution,
    occupancy,
    colors: new Uint8Array(count * 3),
    colorCount: new Uint8Array(count),
  };
}

export function cameraBasis(
  yaw: number,
  pitch: number,
  radius = RADIUS,
  fov = HFOV,
): Basis {
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const camX = sy * cp * radius;
  const camY = sp * radius;
  const camZ = cy * cp * radius;
  const len = Math.hypot(camX, camY, camZ) || 1;
  const fx = -camX / len;
  const fy = -camY / len;
  const fz = -camZ / len;
  let rx = -fz;
  let ry = 0;
  let rz = fx;
  let rl = Math.hypot(rx, ry, rz);
  if (rl < 1e-5) {
    rx = 1;
    ry = 0;
    rz = 0;
    rl = 1;
  }
  rx /= rl;
  ry /= rl;
  rz /= rl;
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;
  return { camX, camY, camZ, rx, ry, rz, ux, uy, uz, fx, fy, fz, tan: Math.tan(fov / 2) };
}

export function rayDirection(basis: Basis, u: number, v: number): [number, number, number] {
  const cx = (u - 0.5) * 2 * basis.tan;
  const cy = (0.5 - v) * 2 * basis.tan;
  const cz = 1;
  const x = basis.rx * cx + basis.ux * cy + basis.fx * cz;
  const y = basis.ry * cx + basis.uy * cy + basis.fy * cz;
  const z = basis.rz * cx + basis.uz * cy + basis.fz * cz;
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

export function countOccupied(volume: Volume): number {
  let n = 0;
  const occ = volume.occupancy;
  for (let i = 0; i < occ.length; i++) if (occ[i]) n++;
  return n;
}

export function occupiedRatio(volume: Volume): number {
  return countOccupied(volume) / volume.occupancy.length;
}

/**
 * Intersect the current solid with the foreground mask.
 * Pixels of 0 carve; pixels of 1 keep and accumulate color.
 * `rgb` is tightly packed RGB, length width*height*3, or null.
 */
export function carveView(
  volume: Volume,
  mask: Uint8Array,
  rgb: Uint8Array | null,
  width: number,
  height: number,
  yaw: number,
  pitch: number,
): number {
  const n = volume.resolution;
  const basis = cameraBasis(yaw, pitch);
  const { occupancy, colors, colorCount } = volume;
  const scale = 2 / n;
  const origin = -1 + scale / 2;
  let carved = 0;

  for (let iz = 0; iz < n; iz++) {
    const z = origin + iz * scale;
    const zBase = iz * n * n;
    for (let iy = 0; iy < n; iy++) {
      const y = origin + iy * scale;
      const yBase = zBase + iy * n;
      for (let ix = 0; ix < n; ix++) {
        const idx = yBase + ix;
        if (!occupancy[idx]) continue;
        const x = origin + ix * scale;
        const dx = x - basis.camX;
        const dy = y - basis.camY;
        const dz = z - basis.camZ;
        const cx = dx * basis.rx + dy * basis.ry + dz * basis.rz;
        const cy = dx * basis.ux + dy * basis.uy + dz * basis.uz;
        const cz = dx * basis.fx + dy * basis.fy + dz * basis.fz;
        if (cz < 0.08) continue;
        const u = 0.5 + cx / cz / (2 * basis.tan);
        const v = 0.5 - cy / cz / (2 * basis.tan);
        if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
        const px = Math.min(width - 1, (u * width) | 0);
        const py = Math.min(height - 1, (v * height) | 0);
        const mi = py * width + px;
        if (!mask[mi]) {
          occupancy[idx] = 0;
          carved++;
          continue;
        }
        if (!rgb || colorCount[idx] >= 12) continue;
        const pi = mi * 3;
        const c = colorCount[idx];
        const next = c + 1;
        const ci = idx * 3;
        colors[ci] = Math.round((colors[ci] * c + rgb[pi]) / next);
        colors[ci + 1] = Math.round((colors[ci + 1] * c + rgb[pi + 1]) / next);
        colors[ci + 2] = Math.round((colors[ci + 2] * c + rgb[pi + 2]) / next);
        colorCount[idx] = next;
      }
    }
  }
  return carved;
}

const FACE_CORNERS: readonly (readonly (readonly [number, number, number])[])[] = [
  // +X, -X, +Y, -Y, +Z, -Z — CCW from the outside
  [
    [1, 0, 1],
    [1, 0, 0],
    [1, 1, 0],
    [1, 1, 1],
  ],
  [
    [0, 0, 0],
    [0, 0, 1],
    [0, 1, 1],
    [0, 1, 0],
  ],
  [
    [0, 1, 1],
    [1, 1, 1],
    [1, 1, 0],
    [0, 1, 0],
  ],
  [
    [0, 0, 0],
    [1, 0, 0],
    [1, 0, 1],
    [0, 0, 1],
  ],
  [
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 1],
  ],
  [
    [1, 0, 0],
    [0, 0, 0],
    [0, 1, 0],
    [1, 1, 0],
  ],
];

const FACE_DELTA: readonly (readonly [number, number, number])[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

const CLAY: readonly [number, number, number] = [0.74, 0.71, 0.66];

export function extractMesh(volume: Volume): MeshData | null {
  const n = volume.resolution;
  const { occupancy, colors, colorCount } = volume;
  if (countOccupied(volume) < 24) return null;

  const scale = 2 / n;
  const world = (g: number) => -1 + g * scale;
  const stride = n + 1;

  const positions: number[] = [];
  const colorAcc: number[] = [];
  const colorN: number[] = [];
  const indices: number[] = [];
  const keyToIndex = new Map<number, number>();

  const voxelColor = (ix: number, iy: number, iz: number): readonly [number, number, number] => {
    if (ix < 0 || iy < 0 || iz < 0 || ix >= n || iy >= n || iz >= n) return CLAY;
    const idx = ix + n * (iy + n * iz);
    if (!colorCount[idx]) return CLAY;
    const c = idx * 3;
    return [colors[c] / 255, colors[c + 1] / 255, colors[c + 2] / 255];
  };

  const vertex = (gx: number, gy: number, gz: number, tint: readonly [number, number, number]) => {
    const key = gx + stride * (gy + stride * gz);
    const found = keyToIndex.get(key);
    if (found !== undefined) {
      colorAcc[found * 3] += tint[0];
      colorAcc[found * 3 + 1] += tint[1];
      colorAcc[found * 3 + 2] += tint[2];
      colorN[found] += 1;
      return found;
    }
    const id = positions.length / 3;
    keyToIndex.set(key, id);
    positions.push(world(gx), world(gy), world(gz));
    colorAcc.push(tint[0], tint[1], tint[2]);
    colorN.push(1);
    return id;
  };

  const occupiedAt = (ix: number, iy: number, iz: number) => {
    if (ix < 0 || iy < 0 || iz < 0 || ix >= n || iy >= n || iz >= n) return false;
    return occupancy[ix + n * (iy + n * iz)] === 1;
  };

  for (let iz = 0; iz < n; iz++) {
    for (let iy = 0; iy < n; iy++) {
      for (let ix = 0; ix < n; ix++) {
        if (!occupiedAt(ix, iy, iz)) continue;
        const tint = voxelColor(ix, iy, iz);
        for (let f = 0; f < 6; f++) {
          const [dx, dy, dz] = FACE_DELTA[f];
          if (occupiedAt(ix + dx, iy + dy, iz + dz)) continue;
          const corners = FACE_CORNERS[f];
          const ids = corners.map(([cx, cy, cz]) => vertex(ix + cx, iy + cy, iz + cz, tint));
          indices.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
        }
      }
    }
  }

  if (indices.length < 12) return null;

  const vcount = positions.length / 3;
  smoothPositions(positions, indices, vcount);

  const colorOut = new Float32Array(positions.length);
  for (let i = 0; i < vcount; i++) {
    const k = colorN[i] || 1;
    colorOut[i * 3] = colorAcc[i * 3] / k;
    colorOut[i * 3 + 1] = colorAcc[i * 3 + 1] / k;
    colorOut[i * 3 + 2] = colorAcc[i * 3 + 2] / k;
  }

  const pos = new Float32Array(positions);
  const index = new Uint32Array(indices);
  return {
    positions: pos,
    normals: computeNormals(pos, index),
    colors: colorOut,
    indices: index,
  };
}

function smoothPositions(positions: number[], indices: number[], vcount: number) {
  const neighbors: number[][] = Array.from({ length: vcount }, () => []);
  const seen = new Set<number>();
  const addEdge = (a: number, b: number) => {
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;
    const key = lo * vcount + hi;
    if (seen.has(key)) return;
    seen.add(key);
    neighbors[a].push(b);
    neighbors[b].push(a);
  };
  for (let i = 0; i < indices.length; i += 3) {
    addEdge(indices[i], indices[i + 1]);
    addEdge(indices[i + 1], indices[i + 2]);
    addEdge(indices[i + 2], indices[i]);
  }

  const next = new Float64Array(positions.length);
  const pairs: readonly [number, number][] = [
    [0.42, -0.43],
    [0.42, -0.43],
    [0.42, -0.43],
  ];
  for (const [lambda, mu] of pairs) {
    for (const factor of [lambda, mu]) {
      next.set(positions);
      for (let i = 0; i < vcount; i++) {
        const nb = neighbors[i];
        if (nb.length === 0) continue;
        let ax = 0;
        let ay = 0;
        let az = 0;
        for (let k = 0; k < nb.length; k++) {
          const j = nb[k] * 3;
          ax += positions[j];
          ay += positions[j + 1];
          az += positions[j + 2];
        }
        const inv = 1 / nb.length;
        const vi = i * 3;
        next[vi] = positions[vi] + factor * (ax * inv - positions[vi]);
        next[vi + 1] = positions[vi + 1] + factor * (ay * inv - positions[vi + 1]);
        next[vi + 2] = positions[vi + 2] + factor * (az * inv - positions[vi + 2]);
      }
      for (let i = 0; i < positions.length; i++) positions[i] = next[i];
    }
  }
}

function computeNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const ai = indices[i] * 3;
    const bi = indices[i + 1] * 3;
    const ci = indices[i + 2] * 3;
    const abx = positions[bi] - positions[ai];
    const aby = positions[bi + 1] - positions[ai + 1];
    const abz = positions[bi + 2] - positions[ai + 2];
    const acx = positions[ci] - positions[ai];
    const acy = positions[ci + 1] - positions[ai + 1];
    const acz = positions[ci + 2] - positions[ai + 2];
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    normals[ai] += nx;
    normals[ai + 1] += ny;
    normals[ai + 2] += nz;
    normals[bi] += nx;
    normals[bi + 1] += ny;
    normals[bi + 2] += nz;
    normals[ci] += nx;
    normals[ci + 1] += ny;
    normals[ci + 2] += nz;
  }
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }
  return normals;
}
