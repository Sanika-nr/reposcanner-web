import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Minimize2,
  Upload,
  FileText,
  Download,
  Save,
  Loader2,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { DocumentItem, Folder, ScannedPage } from '../../types';
import { compressPdfBlob, CompressionQuality, revokePageUrls } from '../../utils/pdfUtils';
import { createId, formatBytes, sanitizeFilename, triggerDownloadBlob } from '../../utils/format';

interface CompressPdfModalProps {
  documents: DocumentItem[];
  folders: Folder[];
  onClose: () => void;
  onSaveDocument: (doc: DocumentItem) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const CompressPdfModal: React.FC<CompressPdfModalProps> = ({
  documents,
  folders,
  onClose,
  onSaveDocument,
  onNotify,
}) => {
  const [sourceBlob, setSourceBlob] = useState<Blob | null>(null);
  const [sourceName, setSourceName] = useState('');
  const [quality, setQuality] = useState<CompressionQuality>('medium');
  const [progress, setProgress] = useState(0);
  const [compressing, setCompressing] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; pages: ScannedPage[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const committedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (!committedRef.current && result) {
        result.pages.forEach(revokePageUrls);
      }
    };
  }, [result]);

  const handleSelectSource = (blob: Blob, name: string) => {
    if (result) {
      result.pages.forEach(revokePageUrls);
      setResult(null);
    }
    setSourceBlob(blob);
    setSourceName(name);
    setProgress(0);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    handleSelectSource(file, file.name.replace(/\.pdf$/i, '') || 'Compressed PDF');
  };

  const handleCompress = async () => {
    if (!sourceBlob || compressing) return;
    if (result) {
      result.pages.forEach(revokePageUrls);
      setResult(null);
    }
    setCompressing(true);
    setProgress(0.05);
    try {
      const out = await compressPdfBlob(sourceBlob, quality, (p) => setProgress(p));
      setResult(out);
      onNotify('PDF compressed successfully!', 'success');
    } catch {
      onNotify('Failed to compress PDF. Ensure it is a valid, unencrypted file.', 'error');
    } finally {
      setCompressing(false);
    }
  };

  const handleSaveToLibrary = () => {
    if (!result) return;
    const pdfUrl = URL.createObjectURL(result.blob);
    const now = Date.now();
    const notesFolder = folders.find((f) => f.id === 'notes')?.id ?? folders[0]?.id ?? 'notes';
    const title = `${sourceName} (Compressed)`;
    const doc: DocumentItem = {
      id: createId('doc'),
      title,
      folderId: notesFolder,
      createdAt: now,
      updatedAt: now,
      pages: result.pages,
      pdfUrl,
      pdfBlob: result.blob,
      thumbnailUrl: result.pages[0]?.previewUrl ?? '',
      ocrText: '',
      activeFilter: 'original',
      sourceType: 'compress',
    };
    committedRef.current = true;
    onSaveDocument(doc);
    onNotify(`Saved "${title}" to Library.`, 'success');
    onClose();
  };

  const handleDownload = () => {
    if (!result) return;
    triggerDownloadBlob(result.blob, `${sanitizeFilename(`${sourceName}_compressed`)}.pdf`);
    onNotify('Downloaded compressed PDF.', 'success');
  };

  const origSize = sourceBlob?.size ?? 0;
  const newSize = result?.blob.size ?? 0;
  const savedPct = origSize > 0 && newSize > 0 ? Math.round(((origSize - newSize) / origSize) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <input ref={fileRef} type="file" accept="application/pdf" onChange={handleFileChange} className="hidden" />

      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#1C2337] border border-[#E2E8F0] dark:border-[#2A334A] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-scale-in">
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#2A334A] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-500/15 flex items-center justify-center text-rose-600 dark:text-rose-400">
              <Minimize2 className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Compress PDF</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Shrink file size directly in the browser</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* Source picker */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                1. Choose PDF Source
              </h3>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 text-xs font-semibold hover:bg-brand-100"
              >
                <Upload className="w-3.5 h-3.5" /> Import PDF from Device
              </button>
            </div>

            {documents.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                {documents.map((doc) => {
                  const active = sourceBlob === doc.pdfBlob;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handleSelectSource(doc.pdfBlob, doc.title)}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all ${
                        active
                          ? 'bg-brand-50 dark:bg-brand-950/50 border-brand-400 dark:border-brand-600'
                          : 'bg-slate-50/70 dark:bg-[#14192D]/60 border-[#E2E8F0] dark:border-[#2A334A] hover:border-brand-300'
                      }`}
                    >
                      <FileText className={`w-4 h-4 shrink-0 ${active ? 'text-brand-600' : 'text-slate-400'}`} />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{doc.title}</p>
                        <p className="text-[11px] text-slate-400">{formatBytes(doc.pdfBlob.size)}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400 p-3 rounded-xl border border-dashed border-slate-200 dark:border-[#2A334A]">
                No PDFs in Library yet — click &ldquo;Import PDF from Device&rdquo; above.
              </p>
            )}

            {sourceBlob && (
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                Selected: <span className="font-semibold">{sourceName}</span> ({formatBytes(origSize)})
              </p>
            )}
          </div>

          {/* Quality preset */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              2. Compression Quality
            </h3>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'high', label: 'High', desc: 'Crisp quality, light reduction' },
                  { id: 'medium', label: 'Medium', desc: 'Balanced clarity & size' },
                  { id: 'low', label: 'Low', desc: 'Maximum size reduction' },
                ] as { id: CompressionQuality; label: string; desc: string }[]
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setQuality(preset.id);
                    if (result) {
                      result.pages.forEach(revokePageUrls);
                      setResult(null);
                    }
                  }}
                  className={`p-3 rounded-xl border-2 text-left transition-all ${
                    quality === preset.id
                      ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/50'
                      : 'border-[#E2E8F0] dark:border-[#2A334A] hover:border-brand-300'
                  }`}
                >
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{preset.label}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">{preset.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Progress */}
          {compressing && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-600" />
                  Compressing pages...
                </span>
                <span>{Math.round(progress * 100)}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-brand-600 to-cyanaccent-500 transition-all"
                  style={{ width: `${Math.max(5, Math.round(progress * 100))}%` }}
                />
              </div>
            </div>
          )}

          {/* Size comparison result */}
          {result && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-xs font-bold uppercase tracking-wide mb-3">
                <CheckCircle2 className="w-4 h-4" />
                Compression Complete
              </div>
              <div className="flex items-center justify-around gap-3">
                <div className="text-center">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Original Size</p>
                  <p className="text-lg font-bold text-slate-800 dark:text-slate-100">{formatBytes(origSize)}</p>
                </div>
                <ArrowRight className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div className="text-center">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Compressed Size</p>
                  <p className="text-lg font-bold text-emerald-700 dark:text-emerald-300">{formatBytes(newSize)}</p>
                </div>
              </div>
              <p className="text-center text-xs font-semibold text-emerald-700 dark:text-emerald-400 mt-2">
                {savedPct > 0 ? `${savedPct}% smaller` : 'Optimized output generated (source was already compact)'}
              </p>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#14192D]/80 border-t border-[#E2E8F0] dark:border-[#2A334A] flex flex-wrap items-center justify-end gap-2 shrink-0">
          {!result ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!sourceBlob || compressing}
                onClick={handleCompress}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white"
              >
                {compressing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Minimize2 className="w-3.5 h-3.5" />}
                {compressing ? 'Compressing...' : 'Compress PDF'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#232B42] border border-[#E2E8F0] dark:border-[#2A334A] hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={handleSaveToLibrary}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
              >
                <Save className="w-3.5 h-3.5" />
                Save to Library
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
