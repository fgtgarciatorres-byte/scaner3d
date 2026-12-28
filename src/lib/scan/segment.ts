import { BG_RADIUS, RETICLE_RADIUS } from "./constants";

export type SegmentResult = {
  mask: Uint8Array;
  /** Foreground pixels / pixels inside the reticle. */
  fill: number;
  /** 0 = flat background, 1 = very noisy ring. */
  busyness: number;
};

function dist(
  r: number,
  g: number,
  b: number,
  br: number,
  bg: number,
  bb: number,
): number {
  const dr = r - br;
  const dg = g - bg;
  const db = b - bb;
  return Math.sqrt(dr * dr * 0.85 + dg * dg * 1.2 + db * db * 0.75);
}

export function segmentFrame(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  sensitivity: number,
): SegmentResult {
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const minSide = Math.min(width, height);
  const rIn = minSide * RETICLE_RADIUS;
  const rOut = minSide * BG_RADIUS;
  const rIn2 = rIn * rIn;
  const rOut2 = rOut * rOut;

  let br = 0;
  let bg = 0;
  let bb = 0;
  let count = 0;
  for (let y = 0; y < height; y++) {
    const dy = y - cy;
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy < rOut2) continue;
      const i = (y * width + x) * 4;
      br += data[i];
      bg += data[i + 1];
      bb += data[i + 2];
      count++;
    }
  }
  if (count === 0) {
    return { mask: new Uint8Array(width * height), fill: 0, busyness: 1 };
  }
  br /= count;
  bg /= count;
  bb /= count;

  let varSum = 0;
  for (let y = 0; y < height; y++) {
    const dy = y - cy;
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy < rOut2) continue;
      const i = (y * width + x) * 4;
      const d = dist(data[i], data[i + 1], data[i + 2], br, bg, bb);
      varSum += d * d;
    }
  }
  const std = Math.sqrt(varSum / count);
  const sens = Math.min(1.8, Math.max(0.55, sensitivity));
  const thresh = (Math.max(24, std * 1.15) * 1.05) / sens;

  const raw = new Uint8Array(width * height);
  let inside = 0;
  for (let y = 0; y < height; y++) {
    const dy = y - cy;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy > rIn2) continue;
      inside++;
      const i = (row + x) * 4;
      if (dist(data[i], data[i + 1], data[i + 2], br, bg, bb) > thresh) raw[row + x] = 1;
    }
  }

  const closed = closeMask(raw, width, height, rIn2, cx, cy);
  let fg = 0;
  for (let i = 0; i < closed.length; i++) if (closed[i]) fg++;
  return {
    mask: closed,
    fill: inside ? fg / inside : 0,
    busyness: Math.max(0, Math.min(1, (std - 8) / 48)),
  };
}

function closeMask(
  raw: Uint8Array,
  width: number,
  height: number,
  rIn2: number,
  cx: number,
  cy: number,
): Uint8Array {
  const dilated = new Uint8Array(raw.length);
  const eroded = new Uint8Array(raw.length);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > rIn2) continue;
      let any = 0;
      for (let oy = -1; oy <= 1 && !any; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (raw[(y + oy) * width + (x + ox)]) {
            any = 1;
            break;
          }
        }
      }
      dilated[y * width + x] = any;
    }
  }
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > rIn2) continue;
      if (!dilated[y * width + x]) continue;
      let all = 1;
      for (const [ox, oy] of [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        if (!dilated[(y + oy) * width + (x + ox)]) {
          all = 0;
          break;
        }
      }
      eroded[y * width + x] = all;
    }
  }
  return eroded;
}
