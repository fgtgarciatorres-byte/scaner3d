import { DEFAULT_PITCH, STATIONS } from "./constants";
import type { MeshData } from "./types";
import { cameraBasis, carveView, createVolume, extractMesh, occupiedRatio, rayDirection } from "./volume";

function sdCappedCylinder(x: number, y: number, z: number, h: number, r: number): number {
  const dx = Math.hypot(x, z) - r;
  const dy = Math.abs(y) - h;
  const ax = Math.max(dx, 0);
  const ay = Math.max(dy, 0);
  return Math.hypot(ax, ay) + Math.min(Math.max(dx, dy), 0);
}

/** Ceramic pawn standing on the origin, about 1.4 units tall. */
export function pawnSdf(x: number, y: number, z: number): number {
  const base = sdCappedCylinder(x, y + 0.58, z, 0.08, 0.46);
  const foot = sdCappedCylinder(x, y + 0.42, z, 0.07, 0.3);
  const stem = sdCappedCylinder(x, y + 0.02, z, 0.3, 0.13);
  const collar = sdCappedCylinder(x, y - 0.3, z, 0.05, 0.24);
  const head = Math.hypot(x, y - 0.52, z) - 0.2;
  return Math.min(base, foot, stem, collar, head);
}

function pawnAlbedo(y: number): [number, number, number] {
  if (y > 0.28) return [214, 206, 194];
  if (y < -0.42) return [120, 112, 102];
  return [176, 166, 152];
}

function renderPawn(size: number, yaw: number, pitch: number): { mask: Uint8Array; rgb: Uint8Array } {
  const basis = cameraBasis(yaw, pitch);
  const mask = new Uint8Array(size * size);
  const rgb = new Uint8Array(size * size * 3);
  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const dir = rayDirection(basis, u, v);
      let t = 0.15;
      let hitY = 0;
      let hit = false;
      for (let step = 0; step < 72; step++) {
        const x = basis.camX + dir[0] * t;
        const y = basis.camY + dir[1] * t;
        const z = basis.camZ + dir[2] * t;
        const d = pawnSdf(x, y, z);
        if (d < 0.012) {
          hit = true;
          hitY = y;
          break;
        }
        t += Math.max(d, 0.012);
        if (t > 5.2) break;
      }
      if (!hit) continue;
      const i = py * size + px;
      mask[i] = 1;
      const albedo = pawnAlbedo(hitY);
      const o = i * 3;
      rgb[o] = albedo[0];
      rgb[o + 1] = albedo[1];
      rgb[o + 2] = albedo[2];
    }
  }
  return { mask, rgb };
}

export async function buildDemoMesh(
  onProgress?: (fraction: number) => void,
): Promise<{ mesh: MeshData; views: number; occupiedRatio: number } | null> {
  const volume = createVolume();
  const size = 80;
  for (let i = 0; i < STATIONS; i++) {
    const yaw = (i / STATIONS) * Math.PI * 2;
    const { mask, rgb } = renderPawn(size, yaw, DEFAULT_PITCH);
    carveView(volume, mask, rgb, size, size, yaw, DEFAULT_PITCH);
    onProgress?.((i + 1) / STATIONS);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  const mesh = extractMesh(volume);
  if (!mesh) return null;
  return { mesh, views: STATIONS, occupiedRatio: occupiedRatio(volume) };
}
