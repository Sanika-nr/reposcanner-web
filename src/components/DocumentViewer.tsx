import React, { useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  ImageDown,
  ScanText,
  Pencil,
  FolderInput,
  Trash2,
  Sparkles,
  Loader2,
  Columns2,
  Rows2,
  FileArchive,
} from 'lucide-react';
import { DocumentItem, FilterType, Folder } from '../types';
import { FILTER_OPTIONS } from '../constants';
import { applyScanFilter } from '../utils/imageFilters';
import { downloadDocumentJpgs, generatePdfFromImages } from '../utils/pdfUtils';
import { sanitizeFilename, triggerDownloadBlob } from '../utils/format';

interface DocumentViewerProps {
  doc: DocumentItem;
  folder?: Folder;
  onBack: () => void;
  onUpdateDoc: (updated: DocumentItem) => void;
  onRename: (doc: DocumentItem) => void;
  onMove: (doc: DocumentItem) => void;
  onRunOcr: (doc: DocumentItem) => void;
  onDelete: (doc: DocumentItem) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const DocumentViewer: React.FC<DocumentViewerProps> = ({
  doc,
  folder,
  onBack,
  onUpdateDoc,
  onRename,
  onMove,
  onRunOcr,
  onDelete,
  onNotify,
}) => {
  const [pageIdx, setPageIdx] = useState(0);
  const [layoutMode, setLayoutMode] = useState<'horizontal' | 'vertical'>('horizontal');
  const [filtering, setFiltering] = useState(false);
  const [downloadingJpg, setDownloadingJpg] = useState(false);

  const safeIdx = Math.min(pageIdx, Math.max(0, doc.pages.length - 1));
  const currentPage = doc.pages[safeIdx];

  const canRefilter = doc.sourceType !== 'watermark';

  const handleFilterChange = async (filter: FilterType) => {
    if (filtering || doc.pages.length === 0) return;
    setFiltering(true);
    try {
      const updatedPages = [];
      for (const page of doc.pages) {
        const cached = page.filterCache?.[filter];
        if (cached) {
          updatedPages.push({
            ...page,
            filter,
            previewUrl: cached,
          });
        } else {
          const enhanced = await applyScanFilter(page.originalBlob, filter);
          updatedPages.push({
            ...page,
            filter,
            previewUrl: enhanced.url,
            width: enhanced.width,
            height: enhanced.height,
            filterCache: {
              ...page.filterCache,
              [filter]: enhanced.url,
            },
          });
        }
      }

      // Rebuild PDF blob to match active filter
      const pdfBlob = await generatePdfFromImages(updatedPages.map((p) => p.previewUrl));
      const newPdfUrl = URL.createObjectURL(pdfBlob);
      if (doc.pdfUrl.startsWith('blob:')) {
        URL.revokeObjectURL(doc.pdfUrl);
      }

      onUpdateDoc({
        ...doc,
        pages: updatedPages,
        activeFilter: filter,
        thumbnailUrl: updatedPages[0]?.previewUrl ?? doc.thumbnailUrl,
        pdfBlob,
        pdfUrl: newPdfUrl,
        updatedAt: Date.now(),
      });
      onNotify(`Applied ${FILTER_OPTIONS.find((f) => f.id === filter)?.label} filter.`, 'success');
    } catch {
      onNotify('Could not apply filter to this document.', 'error');
    } finally {
      setFiltering(false);
    }
  };

  const handleDownloadPdf = () => {
    triggerDownloadBlob(doc.pdfBlob, `${sanitizeFilename(doc.title)}.pdf`);
    onNotify(`Downloaded ${sanitizeFilename(doc.title)}.pdf`, 'success');
  };

  const handleDownloadJpgs = async (asZip = false) => {
    if (downloadingJpg) return;
    setDownloadingJpg(true);
    try {
      await downloadDocumentJpgs(doc.title, doc.pages, asZip);
      onNotify(
        asZip ? 'Downloaded ZIP of JPEG pages.' : `Downloaded ${doc.pages.length} JPEG ${doc.pages.length === 1 ? 'image' : 'images'}.`,
        'success'
      );
    } catch {
      onNotify('Failed to export JPEG images.', 'error');
    } finally {
      setDownloadingJpg(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#F8FAFC] dark:bg-[#0F1322] flex flex-col animate-fade-in">
      {/* Top Toolbar */}
      <header className="h-14 px-3 md:px-5 bg-white dark:bg-[#1C2337] border-b border-[#E2E8F0] dark:border-[#273047] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            aria-label="Back to Library"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm md:text-[15px] font-bold text-slate-900 dark:text-white truncate">{doc.title}</h1>
            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                {doc.pages.length} {doc.pages.length === 1 ? 'page' : 'pages'}
              </span>
              {folder && (
                <span className="inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: folder.color }} />
                  {folder.name}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Desktop & compact actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setLayoutMode((m) => (m === 'horizontal' ? 'vertical' : 'horizontal'))}
            className="hidden sm:flex w-9 h-9 rounded-xl items-center justify-center text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            title={layoutMode === 'horizontal' ? 'Switch to vertical scroll' : 'Switch to single page view'}
          >
            {layoutMode === 'horizontal' ? <Rows2 className="w-4 h-4" /> : <Columns2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => onRunOcr(doc)}
            className="inline-flex items-center gap-1.5 px-2.5 md:px-3 py-1.5 rounded-xl text-xs font-semibold bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/25 transition-colors"
            title="Run OCR"
          >
            <ScanText className="w-4 h-4" />
            <span className="hidden md:inline">Run OCR</span>
          </button>
          <button
            type="button"
            onClick={() => onRename(doc)}
            className="w-8 h-8 md:w-9 md:h-9 rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Rename"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onMove(doc)}
            className="w-8 h-8 md:w-9 md:h-9 rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Move to Folder"
          >
            <FolderInput className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(doc)}
            className="w-8 h-8 md:w-9 md:h-9 rounded-xl flex items-center justify-center text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            title="Delete"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Viewer Canvas */}
      <div className="flex-1 min-h-0 relative overflow-y-auto bg-slate-100/90 dark:bg-slate-950/80 p-4 md:p-8">
        {filtering && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-white">
            <Loader2 className="w-8 h-8 animate-spin text-cyanaccent-400" />
            <span className="text-xs font-semibold">Re-enhancing pages...</span>
          </div>
        )}

        {layoutMode === 'horizontal' ? (
          <div className="h-full min-h-[340px] flex flex-col items-center justify-center relative">
            {currentPage && (
              <div className="relative flex items-center justify-center max-w-full max-h-full">
                <img
                  src={currentPage.previewUrl}
                  alt={`${doc.title} page ${safeIdx + 1}`}
                  className="max-h-[calc(100vh-14.5rem)] max-w-full rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 bg-white object-contain"
                />
              </div>
            )}

            {doc.pages.length > 1 && (
              <>
                <button
                  type="button"
                  disabled={safeIdx === 0}
                  onClick={() => setPageIdx((i) => Math.max(0, i - 1))}
                  className="absolute left-0 md:left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 dark:bg-[#232B42]/95 shadow-lg border border-slate-200 dark:border-[#2A334A] disabled:opacity-30 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-brand-50 dark:hover:bg-slate-700 transition-colors"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  disabled={safeIdx === doc.pages.length - 1}
                  onClick={() => setPageIdx((i) => Math.min(doc.pages.length - 1, i + 1))}
                  className="absolute right-0 md:right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 dark:bg-[#232B42]/95 shadow-lg border border-slate-200 dark:border-[#2A334A] disabled:opacity-30 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-brand-50 dark:hover:bg-slate-700 transition-colors"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
                <div className="mt-4 px-3 py-1 rounded-full bg-slate-900/75 text-white text-xs font-semibold">
                  Page {safeIdx + 1} of {doc.pages.length}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="max-w-3xl mx-auto flex flex-col items-center gap-6">
            {doc.pages.map((p, idx) => (
              <div key={p.id} className="w-full flex flex-col items-center gap-2">
                <img
                  src={p.previewUrl}
                  alt={`${doc.title} page ${idx + 1}`}
                  className="w-full rounded-xl shadow-lg border border-slate-200 dark:border-slate-800 bg-white"
                />
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Page {idx + 1} of {doc.pages.length}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Filter & Download Bar */}
      <footer className="bg-white dark:bg-[#1C2337] border-t border-[#E2E8F0] dark:border-[#273047] px-3 md:px-6 py-3 pb-safe shrink-0">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Filter switcher */}
          {canRefilter ? (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {FILTER_OPTIONS.map((f) => {
                const active = doc.activeFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    disabled={filtering}
                    onClick={() => handleFilterChange(f.id)}
                    className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                      active
                        ? 'bg-brand-600 border-brand-600 text-white shadow-sm'
                        : 'bg-slate-50 dark:bg-[#232B42] border-[#E2E8F0] dark:border-[#2A334A] text-slate-600 dark:text-slate-300 hover:border-brand-300'
                    }`}
                  >
                    {f.id === 'magic' && <Sparkles className="w-3 h-3" />}
                    <span>{f.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-slate-500 dark:text-slate-400">Watermarked PDF copy</div>
          )}

          {/* Downloads */}
          <div className="flex items-center gap-2">
            {doc.pages.length > 1 && (
              <button
                type="button"
                disabled={downloadingJpg}
                onClick={() => handleDownloadJpgs(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-[#232B42] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                title="Download all pages as ZIP"
              >
                <FileArchive className="w-3.5 h-3.5" />
                <span className="hidden md:inline">ZIP</span>
              </button>
            )}
            <button
              type="button"
              disabled={downloadingJpg}
              onClick={() => handleDownloadJpgs(false)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-[#232B42] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
            >
              {downloadingJpg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageDown className="w-3.5 h-3.5" />}
              Download JPG{doc.pages.length > 1 ? 's' : ''}
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white shadow-sm transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
