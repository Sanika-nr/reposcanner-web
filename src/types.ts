export type FilterType = 'magic' | 'super' | 'color' | 'bw' | 'gray' | 'original';

export type SortOption = 'newest' | 'oldest' | 'name' | 'pages';

export type ViewMode = 'grid' | 'list';

export type NavTab = 'library' | 'toolbox';

export type ActiveModal =
  | null
  | 'scanner'
  | 'idcard'
  | 'booksplit'
  | 'qr'
  | 'ocr'
  | 'merge'
  | 'compress'
  | 'watermark'
  | 'collage'
  | 'newFolder';

export interface Folder {
  id: string;
  name: string;
  color: string;
  isDefault?: boolean;
}

export interface Point2D {
  x: number; // normalized 0..1 relative to image width
  y: number; // normalized 0..1 relative to image height
}

export type QuadPoints = [Point2D, Point2D, Point2D, Point2D]; // TL, TR, BR, BL

export interface ScannedPage {
  id: string;
  /** Unprocessed (or cropped) image object URL */
  originalUrl: string;
  /** Pre-rendered enhanced preview object URL for the active filter */
  previewUrl: string;
  /** Optional width / height metadata */
  width: number;
  height: number;
  /** Filter applied to this page */
  filter: FilterType;
  /** Cached object URLs for each filter so switching is instant */
  filterCache?: Partial<Record<FilterType, string>>;
  /** Optional raw Blob for original (used to rebuild PDF or re-filter cleanly) */
  originalBlob: Blob;
  /** Extracted OCR text for this page (if run) */
  ocrText?: string;
}

export interface DocumentItem {
  id: string;
  title: string;
  folderId: string; // 'receipts' | 'ids' | 'notes' | custom id | 'all' fallback -> 'notes'
  createdAt: number;
  updatedAt: number;
  /** Scanned or rendered pages */
  pages: ScannedPage[];
  /** Current PDF blob URL for instant preview / download */
  pdfUrl: string;
  /** PDF Blob kept in memory for merging, compressing, watermarking, downloading */
  pdfBlob: Blob;
  /** Thumbnail URL (usually page 1 previewUrl) */
  thumbnailUrl: string;
  /** Combined extracted OCR text across all pages */
  ocrText: string;
  /** Default/active document filter */
  activeFilter: FilterType;
  /** Whether pages can be dynamically re-filtered (true for scanned/image/rendered docs) */
  sourceType: 'scan' | 'import-pdf' | 'import-image' | 'idcard' | 'booksplit' | 'merge' | 'compress' | 'watermark' | 'collage' | 'ocr-note';
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export interface DraftPage {
  id: string;
  /** Raw uncropped image data/blob URL */
  rawUrl: string;
  rawBlob: Blob;
  /** Cropped image URL (if user adjusted corners) */
  croppedUrl: string;
  croppedBlob: Blob;
  /** Current filter preview URL */
  previewUrl: string;
  previewBlob: Blob;
  filter: FilterType;
  quad: QuadPoints;
  width: number;
  height: number;
}
