import React, { useRef, useState } from 'react';
import {
  X,
  Combine,
  Upload,
  ArrowUp,
  ArrowDown,
  Trash2,
  Download,
  Save,
  Loader2,
  FileText,
  Plus,
} from 'lucide-react';
import { DocumentItem, Folder } from '../../types';
import { mergePdfBlobs, renderPdfToPages } from '../../utils/pdfUtils';
import { createId, defaultDocTitle, sanitizeFilename, triggerDownloadBlob } from '../../utils/format';

interface MergePdfModalProps {
  documents: DocumentItem[];
  folders: Folder[];
  onClose: () => void;
  onSaveDocument: (doc: DocumentItem) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface MergeEntry {
  id: string;
  title: string;
  blob: Blob;
  pageCount?: number;
  source: 'library' | 'upload';
}

export const MergePdfModal: React.FC<MergePdfModalProps> = ({
  documents,
  folders,
  onClose,
  onSaveDocument,
  onNotify,
}) => {
  const [selected, setSelected] = useState<MergeEntry[]>([]);
  const [title, setTitle] = useState(defaultDocTitle('Merged PDF'));
  const [merging, setMerging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const toggleLibraryDoc = (doc: DocumentItem) => {
    setSelected((prev) => {
      const exists = prev.some((e) => e.id === doc.id);
      if (exists) return prev.filter((e) => e.id !== doc.id);
      return [...prev, { id: doc.id, title: doc.title, blob: doc.pdfBlob, pageCount: doc.pages.length, source: 'library' }];
    });
  };

  const handleUploadPdfs = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const added: MergeEntry[] = files.map((file) => ({
      id: createId('ext'),
      title: file.name.replace(/\.pdf$/i, ''),
      blob: file,
      source: 'upload',
    }));
    setSelected((prev) => [...prev, ...added]);
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    setSelected((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const removeItem = (idx: number) => {
    setSelected((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleMerge = async (mode: 'library' | 'download') => {
    if (selected.length < 2 || merging) return;
    setMerging(true);
    try {
      const mergedBlob = await mergePdfBlobs(selected.map((s) => s.blob));
      const cleanTitle = title.trim() || defaultDocTitle('Merged PDF');

      if (mode === 'download') {
        triggerDownloadBlob(mergedBlob, `${sanitizeFilename(cleanTitle)}.pdf`);
        onNotify(`Downloaded ${sanitizeFilename(cleanTitle)}.pdf`, 'success');
        onClose();
        return;
      }

      const pages = await renderPdfToPages(mergedBlob, { scale: 1.4, quality: 0.9 });
      const pdfUrl = URL.createObjectURL(mergedBlob);
      const now = Date.now();
      const notesFolder = folders.find((f) => f.id === 'notes')?.id ?? folders[0]?.id ?? 'notes';

      const doc: DocumentItem = {
        id: createId('doc'),
        title: cleanTitle,
        folderId: notesFolder,
        createdAt: now,
        updatedAt: now,
        pages,
        pdfUrl,
        pdfBlob: mergedBlob,
        thumbnailUrl: pages[0]?.previewUrl ?? '',
        ocrText: '',
        activeFilter: 'original',
        sourceType: 'merge',
      };
      onSaveDocument(doc);
      onNotify(`Merged ${selected.length} PDFs into "${cleanTitle}".`, 'success');
      onClose();
    } catch {
      onNotify('Failed to merge PDFs. Ensure none are password-protected.', 'error');
    } finally {
      setMerging(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <input ref={fileRef} type="file" accept="application/pdf" multiple onChange={handleUploadPdfs} className="hidden" />

      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#1C2337] border border-[#E2E8F0] dark:border-[#2A334A] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-scale-in">
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#2A334A] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Combine className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Merge PDFs</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Select 2 or more PDFs and arrange their order</p>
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
          {/* Library picker */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Add from Library
              </h3>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 text-xs font-semibold hover:bg-brand-100"
              >
                <Upload className="w-3.5 h-3.5" /> Upload External PDFs
              </button>
            </div>

            {documents.length === 0 ? (
              <p className="text-xs text-slate-400 p-3 rounded-xl border border-dashed border-slate-200 dark:border-[#2A334A]">
                No documents in Library yet — upload external PDFs above to merge.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                {documents.map((doc) => {
                  const picked = selected.some((s) => s.id === doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => toggleLibraryDoc(doc)}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all ${
                        picked
                          ? 'bg-brand-50 dark:bg-brand-950/50 border-brand-400 dark:border-brand-600'
                          : 'bg-slate-50/70 dark:bg-[#14192D]/60 border-[#E2E8F0] dark:border-[#2A334A] hover:border-brand-300'
                      }`}
                    >
                      <FileText className={`w-4 h-4 shrink-0 ${picked ? 'text-brand-600' : 'text-slate-400'}`} />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{doc.title}</p>
                        <p className="text-[11px] text-slate-400">{doc.pages.length} pages</p>
                      </div>
                      {!picked && <Plus className="w-3.5 h-3.5 text-slate-400" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Selected order list */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Merge Order ({selected.length})
            </h3>
            {selected.length === 0 ? (
              <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 dark:border-[#2A334A] text-xs text-slate-400">
                Select at least 2 PDFs to combine them in order.
              </div>
            ) : (
              <div className="space-y-2">
                {selected.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white dark:bg-[#232B42] border border-[#E2E8F0] dark:border-[#2A334A]"
                  >
                    <span className="w-6 h-6 rounded-full bg-brand-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{entry.title}</p>
                      <p className="text-[10px] text-slate-400 uppercase">
                        {entry.source === 'library' ? `Library · ${entry.pageCount} pages` : 'Uploaded PDF'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === selected.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Output Filename
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#14192D] border border-[#E2E8F0] dark:border-[#2A334A] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#14192D]/80 border-t border-[#E2E8F0] dark:border-[#2A334A] flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={selected.length < 2 || merging}
            onClick={() => handleMerge('download')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#232B42] border border-[#E2E8F0] dark:border-[#2A334A] hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Download PDF
          </button>
          <button
            type="button"
            disabled={selected.length < 2 || merging}
            onClick={() => handleMerge('library')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white"
          >
            {merging ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {merging ? 'Merging...' : 'Save to Library'}
          </button>
        </div>
      </div>
    </div>
  );
};
