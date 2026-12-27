import { QuadPoints } from '../types';
import { loadImage } from './imageFilters';

export interface DetectionResult {
  quad: QuadPoints;
  confidence: number; // 0..1
  areaRatio: number;
}

const MAX_DETECT_DIM = 220;

/**
 * Lightweight real-time document boundary detector running purely on Canvas pixels.
 * Detects the largest bright rectangular sheet (paper/receipt/card/book) against a
 * contrasting background and extracts ordered corner points [TL, TR, BR, BL].
 */
export function detectDocumentQuadFromSource(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  workCanvas?: HTMLCanvasElement
): DetectionResult | null {
  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
      ? source.naturalWidth || source.width
      : source.width;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
      ? source.naturalHeight || source.height
      : source.height;

  if (!srcW || !srcH || srcW < 40 || srcH < 40) return null;

  const scale = Math.min(1, MAX_DETECT_DIM / Math.max(srcW, srcH));
  const w = Math.max(40, Math.round(srcW * scale));
  const h = Math.max(40, Math.round(srcH * scale));

  const canvas = workCanvas ?? document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(source, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const total = w * h;

  // 1. Grayscale luminance + brightness histogram (for adaptive threshold)
  const gray = new Uint8Array(total);
  const hist = new Uint32Array(256);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const l = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
    gray[i] = l;
    hist[l]++;
  }

  // Compute Otsu threshold to separate paper (bright) vs background (darker)
  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t];
  let sumB = 0;
  let wB = 0;
  let maxVar = 0;
  let otsu = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > maxVar) {
      maxVar = between;
      otsu = t;
    }
  }

  // Check if there is genuine separation between background and paper
  let meanLow = 0;
  let countLow = 0;
  let meanHigh = 0;
  let countHigh = 0;
  for (let i = 0; i < total; i++) {
    if (gray[i] < otsu) {
      meanLow += gray[i];
      countLow++;
    } else {
      meanHigh += gray[i];
      countHigh++;
    }
  }
  if (countLow < total * 0.04 || countHigh < total * 0.12) return null;
  meanLow /= countLow;
  meanHigh /= countHigh;
  const contrast = meanHigh - meanLow;
  if (contrast < 30) return null; // Too flat / low contrast

  // 2. Binary mask (1 = candidate paper pixel) + also require relatively low saturation OR very bright
  const mask = new Uint8Array(total);
  const thr = Math.max(85, Math.min(220, otsu * 0.96 + meanHigh * 0.04));
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
    if (gray[i] >= thr && (sat < 0.42 || gray[i] > 215)) {
      mask[i] = 1;
    }
  }

  // 3. Connected components (BFS) to find largest bright sheet
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let bestCount = 0;
  let bestSeed = -1;
  let bestPixels: Int32Array | null = null;

  for (let y = 2; y < h - 2; y += 2) {
    for (let x = 2; x < w - 2; x += 2) {
      const idx = y * w + x;
      if (!mask[idx] || visited[idx]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = idx;
      visited[idx] = 1;

      while (head < tail) {
        const cur = queue[head++];
        const cy = (cur / w) | 0;
        const cx = cur - cy * w;

        if (cx > 0) {
          const n = cur - 1;
          if (mask[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cx < w - 1) {
          const n = cur + 1;
          if (mask[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cy > 0) {
          const n = cur - w;
          if (mask[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cy < h - 1) {
          const n = cur + w;
          if (mask[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }

      if (tail > bestCount) {
        bestCount = tail;
        bestSeed = idx;
        bestPixels = queue.slice(0, tail);
      }
    }
  }

  if (bestSeed < 0 || !bestPixels) return null;

  const areaRatio = bestCount / total;
  if (areaRatio < 0.14 || areaRatio > 0.94) return null;

  // 4. Find extreme boundary corners [TL, TR, BR, BL] using sum/diff projections
  // Use slightly inset percentile-like averaging to resist single stray pixels
  let minSum = Infinity;
  let maxSum = -Infinity;
  let minDiff = Infinity;
  let maxDiff = -Infinity;
  let tlX = 0, tlY = 0;
  let trX = 0, trY = 0;
  let brX = 0, brY = 0;
  let blX = 0, blY = 0;

  let minX = w, maxX = 0, minY = h, maxY = 0;

  for (let i = 0; i < bestPixels.length; i++) {
    const idx = bestPixels[i];
    const py = (idx / w) | 0;
    const px = idx - py * w;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;

    const sum = px + py;
    const diff = px - py;
    if (sum < minSum) {
      minSum = sum;
      tlX = px;
      tlY = py;
    }
    if (sum > maxSum) {
      maxSum = sum;
      brX = px;
      brY = py;
    }
    if (diff > maxDiff) {
      maxDiff = diff;
      trX = px;
      trY = py;
    }
    if (diff < minDiff) {
      minDiff = diff;
      blX = px;
      blY = py;
    }
  }

  // Polygon area via shoelace formula
  const polyArea =
    0.5 *
    Math.abs(
      tlX * trY - trX * tlY +
      trX * brY - brX * trY +
      brX * blY - blX * brY +
      blX * tlY - tlX * blY
    );
  const polyAreaRatio = polyArea / total;
  if (polyAreaRatio < 0.14) return null;

  // Rectangularity check: real sheet should fill most of its bounding quad
  const rectangularity = Math.min(1, bestCount / Math.max(1, polyArea));
  if (rectangularity < 0.62) return null;

  // Ensure edges aren't collapsed
  const topW = Math.hypot(trX - tlX, trY - tlY);
  const botW = Math.hypot(brX - blX, brY - blY);
  const leftH = Math.hypot(blX - tlX, blY - tlY);
  const rightH = Math.hypot(brX - trX, brY - trY);
  if (Math.min(topW, botW) < w * 0.2 || Math.min(leftH, rightH) < h * 0.2) return null;

  // Check bounding box doesn't just hug all 4 edges (would mean bright wall filling whole frame)
  const touchesBorder =
    (minX <= 1 ? 1 : 0) +
    (maxX >= w - 2 ? 1 : 0) +
    (minY <= 1 ? 1 : 0) +
    (maxY >= h - 2 ? 1 : 0);
  if (touchesBorder >= 4 && areaRatio > 0.85) return null;

  const clamp01 = (v: number) => Math.max(0.005, Math.min(0.995, v));
  const quad: QuadPoints = [
    { x: clamp01(tlX / w), y: clamp01(tlY / h) },
    { x: clamp01(trX / w), y: clamp01(trY / h) },
    { x: clamp01(brX / w), y: clamp01(brY / h) },
    { x: clamp01(blX / w), y: clamp01(blY / h) },
  ];

  // Combine contrast, rectangularity, and ideal frame coverage into confidence score
  const contrastScore = Math.min(1, contrast / 85);
  const areaScore = polyAreaRatio >= 0.22 && polyAreaRatio <= 0.85 ? 1 : 0.72;
  const confidence = Math.max(0, Math.min(1, 0.4 * rectangularity + 0.4 * contrastScore + 0.2 * areaScore));

  return { quad, confidence, areaRatio: polyAreaRatio };
}

/** Check whether two quads are close enough to consider the camera held steady */
export function areQuadsStable(a: QuadPoints, b: QuadPoints, maxCornerDrift = 0.045): boolean {
  for (let i = 0; i < 4; i++) {
    const d = Math.hypot(a[i].x - b[i].x, a[i].y - b[i].y);
    if (d > maxCornerDrift) return false;
  }
  return true;
}

/** Smoothly interpolate between previous and newly detected quad for butter-smooth live overlay */
export function lerpQuad(prev: QuadPoints, next: QuadPoints, alpha = 0.35): QuadPoints {
  return [
    { x: prev[0].x + (next[0].x - prev[0].x) * alpha, y: prev[0].y + (next[0].y - prev[0].y) * alpha },
    { x: prev[1].x + (next[1].x - prev[1].x) * alpha, y: prev[1].y + (next[1].y - prev[1].y) * alpha },
    { x: prev[2].x + (next[2].x - prev[2].x) * alpha, y: prev[2].y + (next[2].y - prev[2].y) * alpha },
    { x: prev[3].x + (next[3].x - prev[3].x) * alpha, y: prev[3].y + (next[3].y - prev[3].y) * alpha },
  ];
}

/** Convenience helper to run edge detection on a static image Blob or URL */
export async function detectDocumentQuadFromBlob(source: Blob | string): Promise<DetectionResult | null> {
  const { img, revoke } = await loadImage(source);
  try {
    return detectDocumentQuadFromSource(img);
  } finally {
    revoke?.();
  }
}
