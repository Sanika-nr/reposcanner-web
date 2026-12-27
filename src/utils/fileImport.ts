import { DocumentItem, FilterType } from '../types';
import { createId } from './format';
import { blobsToScannedPages, generatePdfFromImages, renderPdfToPages } from './pdfUtils';

export async function importFileAsDocument(
  file: File,
  folderId = 'notes'
): Promise<DocumentItem> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const title = file.name.replace(/\.[^/.]+$/, '') || 'Imported Document';
  const now = Date.now();

  if (isPdf) {
    const pages = await renderPdfToPages(file, { scale: 1.5, quality: 0.9 });
    const pdfUrl = URL.createObjectURL(file);
    return {
      id: createId('doc'),
      title,
      folderId,
      createdAt: now,
      updatedAt: now,
      pages,
      pdfUrl,
      pdfBlob: file,
      thumbnailUrl: pages[0]?.previewUrl ?? '',
      ocrText: '',
      activeFilter: 'original',
      sourceType: 'import-pdf',
    };
  }

  // Image file
  const filter: FilterType = 'original';
  const pages = await blobsToScannedPages([file], filter);
  const pdfBlob = await generatePdfFromImages([file]);
  const pdfUrl = URL.createObjectURL(pdfBlob);

  return {
    id: createId('doc'),
    title,
    folderId,
    createdAt: now,
    updatedAt: now,
    pages,
    pdfUrl,
    pdfBlob,
    thumbnailUrl: pages[0]?.previewUrl ?? '',
    ocrText: '',
    activeFilter: filter,
    sourceType: 'import-image',
  };
}

export async function importMultipleImagesAsDocument(
  files: File[],
  title: string,
  folderId = 'notes',
  filter: FilterType = 'original'
): Promise<DocumentItem> {
  const now = Date.now();
  const pages = await blobsToScannedPages(files, filter);
  const pdfSources = pages.map((p) => p.previewUrl);
  const pdfBlob = await generatePdfFromImages(pdfSources);
  const pdfUrl = URL.createObjectURL(pdfBlob);

  return {
    id: createId('doc'),
    title,
    folderId,
    createdAt: now,
    updatedAt: now,
    pages,
    pdfUrl,
    pdfBlob,
    thumbnailUrl: pages[0]?.previewUrl ?? '',
    ocrText: '',
    activeFilter: filter,
    sourceType: 'import-image',
  };
}
