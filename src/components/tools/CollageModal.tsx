import React, { useEffect, useRef, useState } from 'react';
import { X, LayoutPanelTop, Upload, Trash2, Check, Loader2 } from 'lucide-react';
import { DocumentItem, Folder } from '../../types';
import { buildCollagePdf, CollageLayout } from '../../utils/pdfUtils';
import { createId, defaultDocTitle } from '../../utils/format';

interface CollageModalProps {
  folders: Folder[];
  onClose: () => void;
  onSaveDocument: (doc: DocumentItem) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface CollageItem {
  id: string;
  blob: Blob;
  url: string;
}

export const CollageModal: React.FC<CollageModalProps> = ({
  folders,
  onClose,
  onSaveDocument,
  onNotify,
}) => {
  const [images, setImages] = useState<CollageItem[]>([]);
  const [layout, setLayout] = useState<CollageLayout>('2-vertical');
  const [title, setTitle] = useState(defaultDocTitle('Collage'));
  const [building, setBuilding] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const imagesRef = useRef<CollageItem[]>([]);
  imagesRef.current = images;

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((img) => URL.revokeObjectURL(img.url));
    };
  }, []);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setImages((prev) => {
      const remaining = 4 - prev.length;
      if (remaining <= 0) return prev;
      const added = files.slice(0, remaining).map((file) => ({
        id: createId('col'),
        blob: file,
        url: URL.createObjectURL(file),
      }));
      const next = [...prev, ...added];
      if (next.length >= 3) setLayout('2x2-grid');
      return next;
    });
  };

  const removeImage = (id: string) => {
    setImages((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((i) => i.id !== id);
    });
  };

  const handleBuild = async () => {
    if (images.length < 2 || building) return;
    setBuilding(true);
    try {
      const { pdfBlob, pagePreviewBlob, width, height } = await buildCollagePdf(
        images.map((i) => i.blob),
        layout
      );
      const previewUrl = URL.createObjectURL(pagePreviewBlob);
      const pdfUrl = URL.createObjectURL(pdfBlob);
      const now = Date.now();
      const notesFolder = folders.find((f) => f.id === 'notes')?.id ?? folders[0]?.id ?? 'notes';
      const docTitle = title.trim() || defaultDocTitle('Collage');

      const doc: DocumentItem = {
        id: createId('doc'),
        title: docTitle,
        folderId: notesFolder,
        createdAt: now,
        updatedAt: now,
        pages: [
          {
            id: createId('pg'),
            originalUrl: previewUrl,
            previewUrl,
            width,
            height,
            filter: 'original',
            filterCache: { original: previewUrl },
            originalBlob: pagePreviewBlob,
          },
        ],
        pdfUrl,
        pdfBlob,
        thumbnailUrl: previewUrl,
        ocrText: '',
        activeFilter: 'original',
        sourceType: 'collage',
      };
      onSaveDocument(doc);
      onNotify(`Saved "${docTitle}" to Library.`, 'success');
      onClose();
    } catch {
      onNotify('Failed to generate photo collage PDF.', 'error');
    } finally {
      setBuilding(false);
    }
  };

  const slotCount = layout === '2x2-grid' ? 4 : 2;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <input ref={fileRef} type="file" accept="image/*" multiple onChange={handleUpload} className="hidden" />

      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#1C2337] border border-[#E2E8F0] dark:border-[#2A334A] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-scale-in">
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#2A334A] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-pink-50 dark:bg-pink-500/15 flex items-center justify-center text-pink-600 dark:text-pink-400">
              <LayoutPanelTop className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Photo Collage</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Combine 2–4 images onto one A4 PDF page</p>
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
          {/* Layout selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(
                [
                  { id: '2-vertical', label: '2-Up Vertical' },
                  { id: '2-horizontal', label: '2-Up Horizontal' },
                  { id: '2x2-grid', label: '2×2 Grid' },
                ] as { id: CollageLayout; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLayout(opt.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                    layout === opt.id
                      ? 'bg-brand-600 border-brand-600 text-white'
                      : 'border-[#E2E8F0] dark:border-[#2A334A] text-slate-600 dark:text-slate-300 hover:border-brand-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {images.length < 4 && (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 text-xs font-semibold hover:bg-brand-100"
              >
                <Upload className="w-3.5 h-3.5" /> Add Photos ({images.length}/4)
              </button>
            )}
          </div>

          {/* Live A4 Collage Preview */}
          <div className="flex justify-center">
            <div className="w-full max-w-[290px] aspect-[1/1.414] rounded-xl bg-white p-3.5 border border-[#E2E8F0] dark:border-[#2A334A] shadow-md">
              <div
                className={`w-full h-full grid gap-2 ${
                  layout === '2-vertical'
                    ? 'grid-cols-1 grid-rows-2'
                    : layout === '2-horizontal'
                    ? 'grid-cols-2 grid-rows-1'
                    : 'grid-cols-2 grid-rows-2'
                }`}
              >
                {Array.from({ length: slotCount }).map((_, idx) => {
                  const item = images[idx];
                  return (
                    <div
                      key={idx}
                      className="relative rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden"
                    >
                      {item ? (
                        <>
                          <img src={item.url} alt={`Slot ${idx + 1}`} className="w-full h-full object-contain p-1" />
                          <button
                            type="button"
                            onClick={() => removeImage(item.id)}
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-rose-600 transition-colors"
                            aria-label="Remove image"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          className="text-[11px] font-semibold text-slate-400 hover:text-brand-600"
                        >
                          + Photo {idx + 1}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Document Name
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#14192D] border border-[#E2E8F0] dark:border-[#2A334A] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#14192D]/80 border-t border-[#E2E8F0] dark:border-[#2A334A] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={images.length < 2 || building}
            onClick={handleBuild}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white"
          >
            {building ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            {building ? 'Creating...' : 'Save Collage PDF'}
          </button>
        </div>
      </div>
    </div>
  );
};
