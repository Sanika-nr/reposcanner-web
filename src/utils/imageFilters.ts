import { FilterType, QuadPoints } from '../types';

/** Load a Blob or URL into an HTMLImageElement */
export function loadImage(src: string | Blob): Promise<{ img: HTMLImageElement; revoke?: () => void }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let objectUrl: string | undefined;
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      resolve({
        img,
        revoke: objectUrl ? () => URL.revokeObjectURL(objectUrl!) : undefined,
      });
    };
    img.onerror = (err) => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    if (typeof src === 'string') {
      img.src = src;
    } else {
      objectUrl = URL.createObjectURL(src);
      img.src = objectUrl;
    }
  });
}

export function canvasToBlob(canvas: HTMLCanvasElement, mimeType = 'image/jpeg', quality = 0.93): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode canvas image'));
      },
      mimeType,
      quality
    );
  });
}

/**
 * Clamp maximum working dimension for snappy client-side canvas processing
 * while preserving crisp readable document resolution.
 */
function getScaledDims(w: number, h: number, maxDim = 2000): { width: number; height: number } {
  if (w <= maxDim && h <= maxDim) return { width: Math.round(w), height: Math.round(h) };
  const ratio = Math.min(maxDim / w, maxDim / h);
  return { width: Math.max(1, Math.round(w * ratio)), height: Math.max(1, Math.round(h * ratio)) };
}

/**
 * Compute 3x3 homography matrix mapping unit square / destination rect
 * back into source quadrilateral (inverse warp for crisp bilinear sampling).
 */
function computeHomography(
  src: [number, number][],
  dst: [number, number][]
): number[] {
  // Solve linear system A * h = b for 8 unknowns (h8 = 1)
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const [dx, dy] = dst[i];
    const [sx, sy] = src[i];
    A.push([dx, dy, 1, 0, 0, 0, -dx * sx, -dy * sx]);
    b.push(sx);
    A.push([0, 0, 0, dx, dy, 1, -dx * sy, -dy * sy]);
    b.push(sy);
  }

  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[maxRow][col])) maxRow = row;
    }
    [A[col], A[maxRow]] = [A[maxRow], A[col]];
    [b[col], b[maxRow]] = [b[maxRow], b[col]];

    const pivot = A[col][col];
    if (Math.abs(pivot) < 1e-12) continue;

    for (let row = col + 1; row < n; row++) {
      const factor = A[row][col] / pivot;
      for (let k = col; k < n; k++) A[row][k] -= factor * A[col][k];
      b[row] -= factor * b[col];
    }
  }

  const h = new Array<number>(9).fill(0);
  h[8] = 1;
  for (let row = n - 1; row >= 0; row--) {
    let sum = b[row];
    for (let k = row + 1; k < n; k++) sum -= A[row][k] * h[k];
    h[row] = Math.abs(A[row][row]) > 1e-12 ? sum / A[row][row] : 0;
  }

  return h;
}

export function defaultQuad(): QuadPoints {
  return [
    { x: 0.04, y: 0.04 },
    { x: 0.96, y: 0.04 },
    { x: 0.96, y: 0.96 },
    { x: 0.04, y: 0.96 },
  ];
}

export function isFullQuad(quad: QuadPoints): boolean {
  const eps = 0.005;
  return (
    quad[0].x <= eps &&
    quad[0].y <= eps &&
    quad[1].x >= 1 - eps &&
    quad[1].y <= eps &&
    quad[2].x >= 1 - eps &&
    quad[2].y >= 1 - eps &&
    quad[3].x <= eps &&
    quad[3].y >= 1 - eps
  );
}

/**
 * Warp a 4-corner quadrilateral from an image into a clean rectangular canvas.
 */
export async function perspectiveCropBlob(
  source: Blob | string,
  quad: QuadPoints,
  maxDim = 1800
): Promise<{ blob: Blob; width: number; height: number }> {
  const { img, revoke } = await loadImage(source);
  try {
    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;

    if (isFullQuad(quad)) {
      const dims = getScaledDims(sw, sh, maxDim);
      const canvas = document.createElement('canvas');
      canvas.width = dims.width;
      canvas.height = dims.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, dims.width, dims.height);
      const blob = await canvasToBlob(canvas, 'image/jpeg', 0.95);
      return { blob, width: dims.width, height: dims.height };
    }

    const srcPts: [number, number][] = quad.map((p) => [p.x * sw, p.y * sh]);
    const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

    const rawW = Math.max(dist(srcPts[0], srcPts[1]), dist(srcPts[3], srcPts[2]));
    const rawH = Math.max(dist(srcPts[0], srcPts[3]), dist(srcPts[1], srcPts[2]));
    const dims = getScaledDims(Math.max(50, rawW), Math.max(50, rawH), maxDim);

    // Draw source onto a working canvas for fast pixel access
    const srcScale = Math.min(1, 2200 / Math.max(sw, sh));
    const workW = Math.max(1, Math.round(sw * srcScale));
    const workH = Math.max(1, Math.round(sh * srcScale));

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = workW;
    srcCanvas.height = workH;
    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
    srcCtx.drawImage(img, 0, 0, workW, workH);
    const srcData = srcCtx.getImageData(0, 0, workW, workH).data;

    const scaledSrcPts: [number, number][] = srcPts.map(([x, y]) => [x * srcScale, y * srcScale]);
    const dstPts: [number, number][] = [
      [0, 0],
      [dims.width - 1, 0],
      [dims.width - 1, dims.height - 1],
      [0, dims.height - 1],
    ];

    const H = computeHomography(scaledSrcPts, dstPts);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = dims.width;
    outCanvas.height = dims.height;
    const outCtx = outCanvas.getContext('2d')!;
    const outImage = outCtx.createImageData(dims.width, dims.height);
    const dstData = outImage.data;

    const maxX = workW - 1;
    const maxY = workH - 1;

    for (let y = 0; y < dims.height; y++) {
      const h1y = H[1] * y + H[2];
      const h4y = H[4] * y + H[5];
      const h7y = H[7] * y + H[8];
      let outIdx = y * dims.width * 4;

      for (let x = 0; x < dims.width; x++) {
        const w = H[6] * x + h7y;
        const sx = (H[0] * x + h1y) / w;
        const sy = (H[3] * x + h4y) / w;

        const cx = sx < 0 ? 0 : sx > maxX ? maxX : sx;
        const cy = sy < 0 ? 0 : sy > maxY ? maxY : sy;

        const x0 = cx | 0;
        const y0 = cy | 0;
        const x1 = x0 < maxX ? x0 + 1 : maxX;
        const y1 = y0 < maxY ? y0 + 1 : maxY;
        const fx = cx - x0;
        const fy = cy - y0;

        const i00 = (y0 * workW + x0) * 4;
        const i10 = (y0 * workW + x1) * 4;
        const i01 = (y1 * workW + x0) * 4;
        const i11 = (y1 * workW + x1) * 4;

        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;

        dstData[outIdx] = srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
        dstData[outIdx + 1] =
          srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11;
        dstData[outIdx + 2] =
          srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11;
        dstData[outIdx + 3] = 255;
        outIdx += 4;
      }
    }

    outCtx.putImageData(outImage, 0, 0);
    const blob = await canvasToBlob(outCanvas, 'image/jpeg', 0.94);
    return { blob, width: dims.width, height: dims.height };
  } finally {
    revoke?.();
  }
}

/**
 * Estimate smooth local illumination map via fast box blur on a downsampled luminance grid.
 * Used by Magic Enhance to eliminate shadows and turn gray paper uniformly white (#FFFFFF).
 */
function buildIlluminationMap(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { bg: Float32Array; sw: number; sh: number } {
  const targetMax = 128;
  const scale = Math.min(1, targetMax / Math.max(width, height));
  const sw = Math.max(12, Math.round(width * scale));
  const sh = Math.max(12, Math.round(height * scale));
  const lum = new Float32Array(sw * sh);

  // Sample maximum luminance in each coarse cell (paper background is brighter than ink!)
  const cellW = width / sw;
  const cellH = height / sh;

  for (let sy = 0; sy < sh; sy++) {
    const yStart = Math.floor(sy * cellH);
    const yEnd = Math.min(height, Math.ceil((sy + 1) * cellH));
    for (let sx = 0; sx < sw; sx++) {
      const xStart = Math.floor(sx * cellW);
      const xEnd = Math.min(width, Math.ceil((sx + 1) * cellW));
      let maxLum = 0;
      const stepY = Math.max(1, Math.floor((yEnd - yStart) / 4));
      const stepX = Math.max(1, Math.floor((xEnd - xStart) / 4));
      for (let y = yStart; y < yEnd; y += stepY) {
        for (let x = xStart; x < xEnd; x += stepX) {
          const i = (y * width + x) * 4;
          const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          if (l > maxLum) maxLum = l;
        }
      }
      lum[sy * sw + sx] = maxLum;
    }
  }

  // Smooth the illumination map with two passes of separable box blur (large radius)
  const radius = Math.max(3, Math.round(Math.min(sw, sh) * 0.08));
  let src = lum;
  let tmp = new Float32Array(sw * sh);

  for (let pass = 0; pass < 2; pass++) {
    // Horizontal
    for (let y = 0; y < sh; y++) {
      const row = y * sw;
      for (let x = 0; x < sw; x++) {
        let sum = 0;
        let count = 0;
        const x0 = Math.max(0, x - radius);
        const x1 = Math.min(sw - 1, x + radius);
        for (let k = x0; k <= x1; k++) {
          sum += src[row + k];
          count++;
        }
        tmp[row + x] = sum / count;
      }
    }
    // Vertical
    const dst = pass === 0 ? new Float32Array(sw * sh) : src;
    for (let x = 0; x < sw; x++) {
      for (let y = 0; y < sh; y++) {
        let sum = 0;
        let count = 0;
        const y0 = Math.max(0, y - radius);
        const y1 = Math.min(sh - 1, y + radius);
        for (let k = y0; k <= y1; k++) {
          sum += tmp[k * sw + x];
          count++;
        }
        dst[y * sw + x] = sum / count;
      }
    }
    src = dst;
  }

  return { bg: src, sw, sh };
}

/**
 * Subtle unsharp-mask sharpen pass to make scanned text razor crisp.
 */
function applySubtleSharpen(imageData: ImageData, strength = 0.35): void {
  const { data, width, height } = imageData;
  const copy = new Uint8ClampedArray(data);
  const w4 = width * 4;

  for (let y = 1; y < height - 1; y++) {
    const row = y * w4;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x * 4;
      for (let c = 0; c < 3; c++) {
        const center = copy[i + c];
        const avg = (copy[i - 4 + c] + copy[i + 4 + c] + copy[i - w4 + c] + copy[i + w4 + c]) * 0.25;
        const val = center + (center - avg) * strength;
        data[i + c] = val < 0 ? 0 : val > 255 ? 255 : val;
      }
    }
  }
}

/**
 * Apply OKEN-style document enhancement filter directly in browser canvas.
 */
export async function applyScanFilter(
  source: Blob | string,
  filter: FilterType,
  options?: { maxDim?: number; quality?: number }
): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const maxDim = options?.maxDim ?? 1800;
  const quality = options?.quality ?? 0.93;
  const { img, revoke } = await loadImage(source);

  try {
    const dims = getScaledDims(img.naturalWidth || img.width, img.naturalHeight || img.height, maxDim);
    const canvas = document.createElement('canvas');
    canvas.width = dims.width;
    canvas.height = dims.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, dims.width, dims.height);

    if (filter !== 'original') {
      const imageData = ctx.getImageData(0, 0, dims.width, dims.height);
      const data = imageData.data;
      const { width, height } = imageData;

      if (filter === 'magic' || filter === 'super') {
        // Illumination / shadow leveling so gray/shaded paper becomes pure white (#FFFFFF)
        const { bg, sw, sh } = buildIlluminationMap(data, width, height);
        const sxRatio = (sw - 1) / Math.max(1, width - 1);
        const syRatio = (sh - 1) / Math.max(1, height - 1);
        const isSuper = filter === 'super';
        const whiteKnee = isSuper ? 204 : 216;
        const whiteSpan = isSuper ? 24 : 28;
        const contrastMult = isSuper ? 1.32 : 1.2;
        const satBoost = isSuper ? 1.3 : 1.24;

        for (let y = 0; y < height; y++) {
          const sy = y * syRatio;
          const y0 = Math.min(sh - 1, sy | 0);
          const y1 = Math.min(sh - 1, y0 + 1);
          const fy = sy - y0;
          const row0 = y0 * sw;
          const row1 = y1 * sw;

          for (let x = 0; x < width; x++) {
            const sx = x * sxRatio;
            const x0 = Math.min(sw - 1, sx | 0);
            const x1 = Math.min(sw - 1, x0 + 1);
            const fx = sx - x0;

            const top = bg[row0 + x0] * (1 - fx) + bg[row0 + x1] * fx;
            const bot = bg[row1 + x0] * (1 - fx) + bg[row1 + x1] * fx;
            const localBg = Math.max(92, top * (1 - fy) + bot * fy);

            const i = (y * width + x) * 4;
            // Normalize against local paper brightness
            let r = (data[i] / localBg) * 255;
            let g = (data[i + 1] / localBg) * 255;
            let b = (data[i + 2] / localBg) * 255;

            // Clip near-white speckle noise to crisp #FFFFFF and deepen dark ink
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            if (lum > whiteKnee) {
              const t = Math.min(1, (lum - whiteKnee) / whiteSpan);
              r = r + (255 - r) * t;
              g = g + (255 - g) * t;
              b = b + (255 - b) * t;
            } else {
              // High-contrast ink curve + saturation boost for charts/stamps/colored pens
              const factor = lum < 115 ? (isSuper ? 0.72 : 0.8) : 1.05;
              r = (r - 128) * contrastMult + 128 * factor;
              g = (g - 128) * contrastMult + 128 * factor;
              b = (b - 128) * contrastMult + 128 * factor;

              // Subtle saturation lift for ink/highlights
              const gray = 0.299 * r + 0.587 * g + 0.114 * b;
              r = gray + (r - gray) * satBoost;
              g = gray + (g - gray) * satBoost;
              b = gray + (b - gray) * satBoost;
            }

            data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
            data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
            data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
          }
        }
        applySubtleSharpen(imageData, isSuper ? 0.52 : 0.42);
      } else if (filter === 'color') {
        // Vivid colors with brightened white paper background
        for (let i = 0; i < data.length; i += 4) {
          let r = data[i];
          let g = data[i + 1];
          let b = data[i + 2];

          // Gentle white-point lift & contrast
          r = (r - 18) * 1.16;
          g = (g - 18) * 1.16;
          b = (b - 18) * 1.16;

          const gray = 0.299 * r + 0.587 * g + 0.114 * b;
          const sat = 1.28;
          r = gray + (r - gray) * sat;
          g = gray + (g - gray) * sat;
          b = gray + (b - gray) * sat;

          // Brighten high tones cleanly
          if (gray > 205) {
            r += 16;
            g += 16;
            b += 16;
          }

          data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
          data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
          data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
        }
        applySubtleSharpen(imageData, 0.22);
      } else if (filter === 'gray') {
        // Balanced archival grayscale preserving photo gradients and fine shading
        for (let i = 0; i < data.length; i += 4) {
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          let v = (lum - 16) * 1.12;
          if (v > 235) v = 255;
          const out = v < 0 ? 0 : v > 255 ? 255 : v;
          data[i] = out;
          data[i + 1] = out;
          data[i + 2] = out;
        }
        applySubtleSharpen(imageData, 0.2);
      } else if (filter === 'bw') {
        // High-contrast grayscale with illumination leveling for ultra-clean text
        const { bg, sw, sh } = buildIlluminationMap(data, width, height);
        const sxRatio = (sw - 1) / Math.max(1, width - 1);
        const syRatio = (sh - 1) / Math.max(1, height - 1);

        for (let y = 0; y < height; y++) {
          const sy = y * syRatio;
          const y0 = Math.min(sh - 1, sy | 0);
          const y1 = Math.min(sh - 1, y0 + 1);
          const fy = sy - y0;
          const row0 = y0 * sw;
          const row1 = y1 * sw;

          for (let x = 0; x < width; x++) {
            const sx = x * sxRatio;
            const x0 = Math.min(sw - 1, sx | 0);
            const x1 = Math.min(sw - 1, x0 + 1);
            const fx = sx - x0;

            const top = bg[row0 + x0] * (1 - fx) + bg[row0 + x1] * fx;
            const bot = bg[row1 + x0] * (1 - fx) + bg[row1 + x1] * fx;
            const localBg = Math.max(95, top * (1 - fy) + bot * fy);

            const i = (y * width + x) * 4;
            const rawLum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            let norm = (rawLum / localBg) * 255;

            // Aggressive contrast curve for clean text on white paper
            if (norm > 205) norm = 255;
            else if (norm < 110) norm = norm * 0.45;
            else norm = ((norm - 110) / 95) * 255;

            const v = norm < 0 ? 0 : norm > 255 ? 255 : norm;
            data[i] = v;
            data[i + 1] = v;
            data[i + 2] = v;
          }
        }
        applySubtleSharpen(imageData, 0.35);
      }

      ctx.putImageData(imageData, 0, 0);
    }

    const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    const url = URL.createObjectURL(blob);
    return { blob, url, width: dims.width, height: dims.height };
  } finally {
    revoke?.();
  }
}

/**
 * Split a book spread image vertically at a normalized X position (0..1)
 * into Left Page and Right Page blobs.
 */
export async function splitImageVertically(
  source: Blob | string,
  splitRatio: number
): Promise<{ left: { blob: Blob; width: number; height: number }; right: { blob: Blob; width: number; height: number } }> {
  const { img, revoke } = await loadImage(source);
  try {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const ratio = Math.max(0.15, Math.min(0.85, splitRatio));
    const splitX = Math.round(w * ratio);

    const leftCanvas = document.createElement('canvas');
    leftCanvas.width = Math.max(1, splitX);
    leftCanvas.height = h;
    leftCanvas.getContext('2d')!.drawImage(img, 0, 0, splitX, h, 0, 0, splitX, h);

    const rightW = Math.max(1, w - splitX);
    const rightCanvas = document.createElement('canvas');
    rightCanvas.width = rightW;
    rightCanvas.height = h;
    rightCanvas.getContext('2d')!.drawImage(img, splitX, 0, rightW, h, 0, 0, rightW, h);

    const [leftBlob, rightBlob] = await Promise.all([
      canvasToBlob(leftCanvas, 'image/jpeg', 0.94),
      canvasToBlob(rightCanvas, 'image/jpeg', 0.94),
    ]);

    return {
      left: { blob: leftBlob, width: splitX, height: h },
      right: { blob: rightBlob, width: rightW, height: h },
    };
  } finally {
    revoke?.();
  }
}

/**
 * Create a clean blank canvas note image for OCR text saved to library if desired.
 */
export async function renderTextNoteImage(title: string, text: string): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const width = 1240;
  const height = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#4F46E5';
  ctx.fillRect(0, 0, width, 16);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 42px Inter, system-ui, sans-serif';
  ctx.fillText(title.slice(0, 50), 80, 120);

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(80, 152);
  ctx.lineTo(width - 80, 152);
  ctx.stroke();

  ctx.fillStyle = '#334155';
  ctx.font = '28px Inter, system-ui, sans-serif';
  const maxWidth = width - 160;
  const lineHeight = 44;
  let y = 216;
  const paragraphs = text.split('\n');

  for (const para of paragraphs) {
    const words = para.split(/\s+/);
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, 80, y);
        line = word;
        y += lineHeight;
        if (y > height - 90) break;
      } else {
        line = test;
      }
    }
    if (line && y <= height - 90) {
      ctx.fillText(line, 80, y);
    }
    y += lineHeight;
    if (y > height - 90) break;
  }

  const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
  const url = URL.createObjectURL(blob);
  return { blob, url, width, height };
}

/**
 * Rotate an image blob 90 degrees clockwise.
 */
export async function rotateBlob90(source: Blob | string): Promise<{ blob: Blob; width: number; height: number }> {
  const { img, revoke } = await loadImage(source);
  try {
    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;
    const canvas = document.createElement('canvas');
    canvas.width = sh;
    canvas.height = sw;
    const ctx = canvas.getContext('2d')!;
    ctx.translate(sh, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(img, 0, 0, sw, sh);
    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.94);
    return { blob, width: sh, height: sw };
  } finally {
    revoke?.();
  }
}
