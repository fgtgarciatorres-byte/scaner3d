import { BG_RADIUS, HFOV, RETICLE_RADIUS } from "./constants";

export type FlowEstimate = {
  /** Change in orbit yaw, radians. Positive when the camera orbits to +X. */
  yawDelta: number;
  shiftPx: number;
};

function toGray(data: Uint8ClampedArray, size: number, out: Uint8Array) {
  for (let i = 0, p = 0; i < size * size; i++, p += 4) {
    out[i] = (data[p] * 0.3 + data[p + 1] * 0.55 + data[p + 2] * 0.15) | 0;
  }
}

/**
 * Horizontal shift of the background ring between two square frames.
 * Returns null when the ring has no usable texture.
 */
export function estimateFlow(
  prevRgba: Uint8ClampedArray,
  nextRgba: Uint8ClampedArray,
  size: number,
  prevGray: Uint8Array,
  nextGray: Uint8Array,
): FlowEstimate | null {
  toGray(prevRgba, size, prevGray);
  toGray(nextRgba, size, nextGray);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const rad = size * ((RETICLE_RADIUS + BG_RADIUS) / 2);
  const shifts: number[] = [];
  const samples = 36;
  const search = 8;

  for (let s = 0; s < samples; s++) {
    const a = (s / samples) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * rad);
    const y = Math.round(cy + Math.sin(a) * rad);
    if (x < search + 2 || y < 3 || x >= size - search - 2 || y >= size - 3) continue;

    let best = 0;
    let bestScore = Infinity;
    let second = Infinity;
    for (let dx = -search; dx <= search; dx++) {
      let score = 0;
      for (let oy = -2; oy <= 2; oy++) {
        const row0 = (y + oy) * size;
        for (let ox = -2; ox <= 2; ox++) {
          const d = prevGray[row0 + x + ox] - nextGray[row0 + x + ox + dx];
          score += d * d;
        }
      }
      if (score < bestScore) {
        second = bestScore;
        bestScore = score;
        best = dx;
      } else if (score < second) {
        second = score;
      }
    }
    if (second - bestScore < bestScore * 0.08 + 80) continue;
    shifts.push(best);
  }

  if (shifts.length < 8) return null;
  shifts.sort((a, b) => a - b);
  const median = shifts[shifts.length >> 1];
  return {
    yawDelta: (-median / size) * HFOV,
    shiftPx: median,
  };
}
