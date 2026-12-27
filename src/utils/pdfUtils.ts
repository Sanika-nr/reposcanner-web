import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import JSZip from 'jszip';
import { A4_HEIGHT_PT, A4_WIDTH_PT } from '../constants';
import { FilterType, ScannedPage } from '../types';
import { applyScanFilter, canvasToBlob, loadImage } from './imageFilters';
import { createId, sanitizeFilename, triggerDownloadBlob } from './format';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/** Convert any Blob (jpeg/png/webp) into JPEG bytes via canvas if needed */
async function ensureJpegBytes(blob: Blob, quality = 0.92): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const { img, revoke } = await loadImage(blob);
  try {
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (blob.type === 'image/jpeg') {
      const buf = new Uint8Array(await blob.arrayBuffer());
      return { bytes: buf, width, height };
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
    return { bytes: new Uint8Array(await jpegBlob.arrayBuffer()), width, height };
  } finally {
    revoke?.();
  }
}

/**
 * Create a clean multi-page A4 (or auto-oriented A4) PDF from image blobs/URLs.
 */
export async function generatePdfFromImages(
  sources: (Blob | string)[],
  options?: { fitMode?: 'contain' | 'full'; marginPt?: number; autoOrientation?: boolean }
): Promise<Blob> {
  const fitMode = options?.fitMode ?? 'contain';
  const margin = options?.marginPt ?? 24;
  const autoOrient = options?.autoOrientation ?? true;

  const pdfDoc = await PDFDocument.create();

  for (const src of sources) {
    let blob: Blob;
    if (typeof src === 'string') {
      const res = await fetch(src);
      blob = await res.blob();
    } else {
      blob = src;
    }
    const { bytes, width, height } = await ensureJpegBytes(blob, 0.92);
    const embedded = await pdfDoc.embedJpg(bytes);

    const isLandscape = autoOrient && width > height * 1.08;
    const pageW = isLandscape ? A4_HEIGHT_PT : A4_WIDTH_PT;
    const pageH = isLandscape ? A4_WIDTH_PT : A4_HEIGHT_PT;
    const page = pdfDoc.addPage([pageW, pageH]);

    const availW = pageW - (fitMode === 'full' ? 0 : margin * 2);
    const availH = pageH - (fitMode === 'full' ? 0 : margin * 2);

    const scale = Math.min(availW / width, availH / height);
    const drawW = width * scale;
    const drawH = height * scale;
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;

    page.drawImage(embedded, { x, y, width: drawW, height: drawH });
  }

  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
}

/**
 * Build an ID Card PDF (A4 portrait):
 * - 1 sq: centers 1 card image neatly with crisp margins and subtle border
 * - 2 sq: stacks Front & Back vertically onto a single centered A4 page
 */
export async function buildIdCardPdf(
  sides: Blob[],
  mode: '1sq' | '2sq'
): Promise<{ pdfBlob: Blob; pagePreviewBlob: Blob; width: number; height: number }> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);

  // Also render a crisp canvas preview so the Library thumbnail & Viewer match the exact A4 ID sheet
  const sheetW = 1240;
  const sheetH = 1754;
  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = sheetW;
  sheetCanvas.height = sheetH;
  const sCtx = sheetCanvas.getContext('2d')!;
  sCtx.fillStyle = '#FFFFFF';
  sCtx.fillRect(0, 0, sheetW, sheetH);

  const loaded = await Promise.all(sides.slice(0, mode === '1sq' ? 1 : 2).map((b) => loadImage(b)));
  try {
    const drawBorderAndImagePdf = async (
      blob: Blob,
      imgW: number,
      imgH: number,
      boxX: number,
      boxY: number,
      boxW: number,
      boxH: number
    ) => {
      const { bytes } = await ensureJpegBytes(blob, 0.94);
      const jpg = await pdfDoc.embedJpg(bytes);
      const scale = Math.min(boxW / imgW, boxH / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const x = boxX + (boxW - drawW) / 2;
      const y = boxY + (boxH - drawH) / 2;

      // Subtle card border
      page.drawRectangle({
        x: x - 3,
        y: y - 3,
        width: drawW + 6,
        height: drawH + 6,
        borderColor: rgb(0.82, 0.85, 0.9),
        borderWidth: 1,
        color: rgb(1, 1, 1),
      });
      page.drawImage(jpg, { x, y, width: drawW, height: drawH });
    };

    const drawBorderAndImageCanvas = (
      img: HTMLImageElement,
      boxX: number,
      boxY: number,
      boxW: number,
      boxH: number,
      label?: string
    ) => {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const scale = Math.min(boxW / iw, boxH / ih);
      const drawW = iw * scale;
      const drawH = ih * scale;
      const x = boxX + (boxW - drawW) / 2;
      const y = boxY + (boxH - drawH) / 2;

      if (label) {
        sCtx.fillStyle = '#64748B';
        sCtx.font = '600 22px Inter, system-ui, sans-serif';
        sCtx.textAlign = 'center';
        sCtx.fillText(label, sheetW / 2, y - 18);
      }

      sCtx.fillStyle = '#FFFFFF';
      sCtx.strokeStyle = '#CBD5E1';
      sCtx.lineWidth = 3;
      sCtx.fillRect(x - 6, y - 6, drawW + 12, drawH + 12);
      sCtx.strokeRect(x - 6, y - 6, drawW + 12, drawH + 12);
      sCtx.drawImage(img, x, y, drawW, drawH);
    };

    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

    if (mode === '1sq' || loaded.length === 1) {
      const iw = loaded[0].img.naturalWidth || loaded[0].img.width;
      const ih = loaded[0].img.naturalHeight || loaded[0].img.height;
      const boxW = A4_WIDTH_PT * 0.72;
      const boxH = A4_HEIGHT_PT * 0.44;
      await drawBorderAndImagePdf(sides[0], iw, ih, (A4_WIDTH_PT - boxW) / 2, (A4_HEIGHT_PT - boxH) / 2, boxW, boxH);
      drawBorderAndImageCanvas(
        loaded[0].img,
        sheetW * 0.14,
        sheetH * 0.28,
        sheetW * 0.72,
        sheetH * 0.44
      );
    } else {
      const boxW = A4_WIDTH_PT * 0.7;
      const boxH = A4_HEIGHT_PT * 0.32;
      const gap = 58;
      const totalH = boxH * 2 + gap;
      const bottomY = (A4_HEIGHT_PT - totalH) / 2;
      const topY = bottomY + boxH + gap;

      const label1 = 'FRONT SIDE';
      const label2 = 'BACK SIDE';
      page.drawText(label1, {
        x: A4_WIDTH_PT / 2 - font.widthOfTextAtSize(label1, 9) / 2,
        y: topY + boxH + 10,
        size: 9,
        font,
        color: rgb(0.39, 0.45, 0.55),
      });
      page.drawText(label2, {
        x: A4_WIDTH_PT / 2 - font.widthOfTextAtSize(label2, 9) / 2,
        y: bottomY + boxH + 10,
        size: 9,
        font,
        color: rgb(0.39, 0.45, 0.55),
      });

      const iw0 = loaded[0].img.naturalWidth || loaded[0].img.width;
      const ih0 = loaded[0].img.naturalHeight || loaded[0].img.height;
      const iw1 = loaded[1].img.naturalWidth || loaded[1].img.width;
      const ih1 = loaded[1].img.naturalHeight || loaded[1].img.height;

      await drawBorderAndImagePdf(sides[0], iw0, ih0, (A4_WIDTH_PT - boxW) / 2, topY, boxW, boxH);
      await drawBorderAndImagePdf(sides[1], iw1, ih1, (A4_WIDTH_PT - boxW) / 2, bottomY, boxW, boxH);

      const cBoxW = sheetW * 0.7;
      const cBoxH = sheetH * 0.32;
      const cGap = 120;
      const cTopY = (sheetH - (cBoxH * 2 + cGap)) / 2;
      drawBorderAndImageCanvas(loaded[0].img, (sheetW - cBoxW) / 2, cTopY, cBoxW, cBoxH, 'FRONT SIDE');
      drawBorderAndImageCanvas(loaded[1].img, (sheetW - cBoxW) / 2, cTopY + cBoxH + cGap, cBoxW, cBoxH, 'BACK SIDE');
    }
  } finally {
    loaded.forEach((l) => l.revoke?.());
  }

  const pdfBytes = await pdfDoc.save();
  const pagePreviewBlob = await canvasToBlob(sheetCanvas, 'image/jpeg', 0.92);
  return {
    pdfBlob: new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' }),
    pagePreviewBlob,
    width: sheetW,
    height: sheetH,
  };
}

/**
 * Render all pages of a PDF Blob into ScannedPage objects using pdfjs-dist.
 */
export async function renderPdfToPages(
  pdfBlob: Blob,
  options?: { scale?: number; quality?: number; maxPages?: number; onProgress?: (p: number) => void }
): Promise<ScannedPage[]> {
  const scale = options?.scale ?? 1.5;
  const quality = options?.quality ?? 0.9;
  const arrayBuf = await pdfBlob.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuf) });
  const pdf = await loadingTask.promise;
  const pageCount = options?.maxPages ? Math.min(pdf.numPages, options.maxPages) : pdf.numPages;

  const pages: ScannedPage[] = [];
  for (let i = 1; i <= pageCount; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;
    const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    const url = URL.createObjectURL(blob);

    pages.push({
      id: createId('pg'),
      originalUrl: url,
      previewUrl: url,
      width: canvas.width,
      height: canvas.height,
      filter: 'original',
      filterCache: { original: url },
      originalBlob: blob,
    });
    options?.onProgress?.(i / pageCount);
  }

  await pdf.destroy();
  return pages;
}

/**
 * Merge multiple PDF Blobs in exact order via pdf-lib.
 */
export async function mergePdfBlobs(pdfBlobs: Blob[]): Promise<Blob> {
  const merged = await PDFDocument.create();
  for (const blob of pdfBlobs) {
    const bytes = await blob.arrayBuffer();
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const copied = await merged.copyPages(doc, doc.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  const out = await merged.save();
  return new Blob([out as unknown as BlobPart], { type: 'application/pdf' });
}

export type CompressionQuality = 'high' | 'medium' | 'low';

/**
 * Compress a PDF by re-rendering pages to compressed JPEG via canvas and rebuilding with pdf-lib.
 */
export async function compressPdfBlob(
  pdfBlob: Blob,
  quality: CompressionQuality,
  onProgress?: (p: number) => void
): Promise<{ blob: Blob; pages: ScannedPage[] }> {
  const settings = {
    high: { scale: 1.5, jpegQuality: 0.78 },
    medium: { scale: 1.15, jpegQuality: 0.56 },
    low: { scale: 0.85, jpegQuality: 0.36 },
  }[quality];

  const arrayBuf = await pdfBlob.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuf) });
  const srcPdf = await loadingTask.promise;
  const outPdf = await PDFDocument.create();
  const previewPages: ScannedPage[] = [];

  for (let i = 1; i <= srcPdf.numPages; i++) {
    const srcPage = await srcPdf.getPage(i);
    const baseVp = srcPage.getViewport({ scale: 1 });
    const renderVp = srcPage.getViewport({ scale: settings.scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(renderVp.width));
    canvas.height = Math.max(1, Math.round(renderVp.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await srcPage.render({ canvasContext: ctx, viewport: renderVp }).promise;
    const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', settings.jpegQuality);
    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());

    const embedded = await outPdf.embedJpg(jpgBytes);
    const newPage = outPdf.addPage([baseVp.width, baseVp.height]);
    newPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: baseVp.width,
      height: baseVp.height,
    });

    const url = URL.createObjectURL(jpgBlob);
    previewPages.push({
      id: createId('pg'),
      originalUrl: url,
      previewUrl: url,
      width: canvas.width,
      height: canvas.height,
      filter: 'original',
      filterCache: { original: url },
      originalBlob: jpgBlob,
    });

    onProgress?.(i / srcPdf.numPages);
  }

  await srcPdf.destroy();
  const outBytes = await outPdf.save();
  return {
    blob: new Blob([outBytes as unknown as BlobPart], { type: 'application/pdf' }),
    pages: previewPages,
  };
}

function hexToRgb01(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

/**
 * Stamp diagonal text watermark across every page of a PDF via pdf-lib.
 */
export async function applyWatermarkToPdf(
  pdfBlob: Blob,
  options: {
    text: string;
    opacity: number; // 0.05..0.85
    color: string; // hex
    angle: number; // degrees, e.g., -45 or 45
    fontSize?: number;
    tiled?: boolean;
  }
): Promise<Blob> {
  const bytes = await pdfBlob.arrayBuffer();
  const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const { r, g, b } = hexToRgb01(options.color);
  const text = options.text.trim() || 'CONFIDENTIAL';
  const rad = (options.angle * Math.PI) / 180;

  for (const page of pdfDoc.getPages()) {
    const { width, height } = page.getSize();
    const baseSize = options.fontSize ?? Math.max(28, Math.min(72, Math.min(width, height) * 0.085));
    const textWidth = font.widthOfTextAtSize(text, baseSize);

    if (options.tiled) {
      const tileSize = Math.max(18, baseSize * 0.58);
      const tWidth = font.widthOfTextAtSize(text, tileSize);
      const stepX = Math.max(170, tWidth + 80);
      const stepY = Math.max(130, tileSize * 4);
      for (let y = -height * 0.2; y < height * 1.2; y += stepY) {
        for (let x = -width * 0.2; x < width * 1.2; x += stepX) {
          page.drawText(text, {
            x,
            y,
            size: tileSize,
            font,
            color: rgb(r, g, b),
            opacity: options.opacity,
            rotate: degrees(options.angle),
          });
        }
      }
    } else {
      // Center rotated text cleanly around page midpoint
      const dx = (textWidth / 2) * Math.cos(rad) - (baseSize * 0.35) * Math.sin(rad);
      const dy = (textWidth / 2) * Math.sin(rad) + (baseSize * 0.35) * Math.cos(rad);
      page.drawText(text, {
        x: width / 2 - dx,
        y: height / 2 - dy,
        size: baseSize,
        font,
        color: rgb(r, g, b),
        opacity: options.opacity,
        rotate: degrees(options.angle),
      });
    }
  }

  const outBytes = await pdfDoc.save();
  return new Blob([outBytes as unknown as BlobPart], { type: 'application/pdf' });
}

export type CollageLayout = '2-vertical' | '2-horizontal' | '2x2-grid';

/**
 * Render 2-4 images into a single clean A4 Photo Collage PDF page + preview canvas blob.
 */
export async function buildCollagePdf(
  blobs: Blob[],
  layout: CollageLayout
): Promise<{ pdfBlob: Blob; pagePreviewBlob: Blob; width: number; height: number }> {
  const sheetW = 1240;
  const sheetH = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sheetW, sheetH);

  const margin = 48;
  const gap = 28;
  const innerW = sheetW - margin * 2;
  const innerH = sheetH - margin * 2;

  const rects: { x: number; y: number; w: number; h: number }[] = [];
  if (layout === '2-vertical') {
    const cellH = (innerH - gap) / 2;
    rects.push({ x: margin, y: margin, w: innerW, h: cellH });
    rects.push({ x: margin, y: margin + cellH + gap, w: innerW, h: cellH });
  } else if (layout === '2-horizontal') {
    const cellW = (innerW - gap) / 2;
    rects.push({ x: margin, y: margin, w: cellW, h: innerH });
    rects.push({ x: margin + cellW + gap, y: margin, w: cellW, h: innerH });
  } else {
    const cellW = (innerW - gap) / 2;
    const cellH = (innerH - gap) / 2;
    rects.push({ x: margin, y: margin, w: cellW, h: cellH });
    rects.push({ x: margin + cellW + gap, y: margin, w: cellW, h: cellH });
    rects.push({ x: margin, y: margin + cellH + gap, w: cellW, h: cellH });
    rects.push({ x: margin + cellW + gap, y: margin + cellH + gap, w: cellW, h: cellH });
  }

  const loaded = await Promise.all(blobs.slice(0, rects.length).map((b) => loadImage(b)));
  try {
    loaded.forEach(({ img }, idx) => {
      const r = rects[idx];
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;

      // Subtle frame background
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(r.x, r.y, r.w, r.h);

      // Cover-crop or contain? Contain keeps entire photo/document visible without cutting edges!
      const scale = Math.min(r.w / iw, r.h / ih);
      const drawW = iw * scale;
      const drawH = ih * scale;
      const dx = r.x + (r.w - drawW) / 2;
      const dy = r.y + (r.h - drawH) / 2;
      ctx.drawImage(img, dx, dy, drawW, drawH);

      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    });
  } finally {
    loaded.forEach((l) => l.revoke?.());
  }

  const pagePreviewBlob = await canvasToBlob(canvas, 'image/jpeg', 0.93);
  const pdfBlob = await generatePdfFromImages([pagePreviewBlob], { fitMode: 'full', autoOrientation: false });
  return { pdfBlob, pagePreviewBlob, width: sheetW, height: sheetH };
}

/**
 * Download every page of a document as high-quality JPEG images (direct if 1 page, ZIP if multi-page optional).
 */
export async function downloadDocumentJpgs(
  title: string,
  pages: ScannedPage[],
  asZip = false
): Promise<void> {
  const safe = sanitizeFilename(title);
  if (pages.length === 1 || !asZip) {
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      const res = await fetch(p.previewUrl);
      const raw = await res.blob();
      const { bytes } = await ensureJpegBytes(raw, 0.94);
      const jpgBlob = new Blob([bytes as unknown as BlobPart], { type: 'image/jpeg' });
      const name = pages.length === 1 ? `${safe}.jpg` : `${safe}_page_${i + 1}.jpg`;
      triggerDownloadBlob(jpgBlob, name);
      if (pages.length > 1) {
        await new Promise((r) => setTimeout(r, 180));
      }
    }
    return;
  }

  const zip = new JSZip();
  for (let i = 0; i < pages.length; i++) {
    const res = await fetch(pages[i].previewUrl);
    const raw = await res.blob();
    const { bytes } = await ensureJpegBytes(raw, 0.94);
    zip.file(`${safe}_page_${i + 1}.jpg`, bytes);
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerDownloadBlob(zipBlob, `${safe}_images.zip`);
}

/**
 * Helper to turn raw blobs into ScannedPage[] with a given default filter.
 */
export async function blobsToScannedPages(
  blobs: Blob[],
  filter: FilterType = 'magic'
): Promise<ScannedPage[]> {
  const pages: ScannedPage[] = [];
  for (const blob of blobs) {
    const originalUrl = URL.createObjectURL(blob);
    let previewUrl = originalUrl;
    let width = 1200;
    let height = 1600;
    const filterCache: Partial<Record<FilterType, string>> = { original: originalUrl };

    if (filter !== 'original') {
      const enhanced = await applyScanFilter(blob, filter);
      previewUrl = enhanced.url;
      width = enhanced.width;
      height = enhanced.height;
      filterCache[filter] = previewUrl;
    } else {
      const { img, revoke } = await loadImage(blob);
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
      revoke?.();
    }

    pages.push({
      id: createId('pg'),
      originalUrl,
      previewUrl,
      width,
      height,
      filter,
      filterCache,
      originalBlob: blob,
    });
  }
  return pages;
}

/**
 * Revoke all blob URLs associated with a ScannedPage safely (avoiding double-revoke issues).
 */
export function revokePageUrls(page: ScannedPage): void {
  const urls = new Set<string>();
  urls.add(page.originalUrl);
  urls.add(page.previewUrl);
  if (page.filterCache) {
    Object.values(page.filterCache).forEach((u) => {
      if (u) urls.add(u);
    });
  }
  urls.forEach((u) => {
    if (u.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(u);
      } catch {
        // ignore
      }
    }
  });
}
