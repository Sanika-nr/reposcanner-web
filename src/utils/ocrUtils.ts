import { createWorker } from 'tesseract.js';

export interface OcrProgress {
  status: string;
  progress: number; // 0..1
}

/**
 * Run client-side OCR using tesseract.js on one or more image URLs/Blobs.
 */
export async function runOcrOnImages(
  images: (string | Blob)[],
  onProgress?: (info: OcrProgress) => void
): Promise<{ combinedText: string; pageTexts: string[] }> {
  const total = images.length || 1;
  const pageTexts: string[] = [];

  onProgress?.({ status: 'Loading OCR engine...', progress: 0.05 });

  let currentPageIndex = 0;
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (onProgress && typeof m.progress === 'number') {
        const overall = (currentPageIndex + m.progress) / total;
        let label = m.status || 'Recognizing text...';
        if (label === 'recognizing text') {
          label = total > 1 ? `Reading page ${currentPageIndex + 1} of ${total}...` : 'Recognizing text...';
        } else if (label === 'loading tesseract core' || label === 'loading language traineddata') {
          label = 'Preparing OCR engine...';
        }
        onProgress({ status: label, progress: Math.max(0.05, Math.min(0.99, overall)) });
      }
    },
  });

  try {
    for (let i = 0; i < images.length; i++) {
      currentPageIndex = i;
      const { data } = await worker.recognize(images[i]);
      pageTexts.push((data.text || '').trim());
    }
  } finally {
    await worker.terminate();
  }

  onProgress?.({ status: 'Done', progress: 1 });
  const combinedText = pageTexts
    .map((t, i) => (images.length > 1 && t ? `--- Page ${i + 1} ---\n${t}` : t))
    .filter(Boolean)
    .join('\n\n')
    .trim();

  return { combinedText, pageTexts };
}
