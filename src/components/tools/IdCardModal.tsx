import React, { useRef, useState, useEffect } from 'react';
import {
  X,
  CreditCard,
  Upload,
  Camera,
  Check,
  Loader2,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { DocumentItem, FilterType, Folder } from '../../types';
import { applyScanFilter, canvasToBlob } from '../../utils/imageFilters';
import { buildIdCardPdf } from '../../utils/pdfUtils';
import { createId, defaultDocTitle } from '../../utils/format';

interface IdCardModalProps {
  folders: Folder[];
  onClose: () => void;
  onSaveDocument: (doc: DocumentItem) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type IdMode = '1sq' | '2sq';

interface SideAsset {
  blob: Blob;
  url: string;
}

export const IdCardModal: React.FC<IdCardModalProps> = ({
  folders,
  onClose,
  onSaveDocument,
  onNotify,
}) => {
  const [mode, setMode] = useState<IdMode | null>(null);
  const [front, setFront] = useState<SideAsset | null>(null);
  const [back, setBack] = useState<SideAsset | null>(null);
  const [filter, setFilter] = useState<FilterType>('magic');
  const [title, setTitle] = useState(defaultDocTitle('ID Card'));
  const [capturingSlot, setCapturingSlot] = useState<'front' | 'back' | null>(null);
  const [building, setBuilding] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingSlotRef = useRef<'front' | 'back'>('front');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (front) URL.revokeObjectURL(front.url);
      if (back) URL.revokeObjectURL(back.url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!capturingSlot) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        onNotify('Camera permission denied. Upload the card photo instead.', 'error');
        setCapturingSlot(null);
      }
    })();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [capturingSlot, onNotify]);

  const setSlot = (slot: 'front' | 'back', blob: Blob) => {
    const url = URL.createObjectURL(blob);
    if (slot === 'front') {
      if (front) URL.revokeObjectURL(front.url);
      setFront({ blob, url });
    } else {
      if (back) URL.revokeObjectURL(back.url);
      setBack({ blob, url });
    }
  };

  const handleCaptureShot = async () => {
    if (!videoRef.current || !capturingSlot) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 1280;
    canvas.height = videoRef.current.videoHeight || 720;
    canvas.getContext('2d')!.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.94);
    setSlot(capturingSlot, blob);
    setCapturingSlot(null);
  };

  const handlePickFile = (slot: 'front' | 'back') => {
    pendingSlotRef.current = slot;
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSlot(pendingSlotRef.current, file);
  };

  const isReady = mode === '1sq' ? Boolean(front) : Boolean(front && back);

  const handleCreatePdf = async () => {
    if (!mode || !isReady || building) return;
    setBuilding(true);
    try {
      const rawSides = mode === '1sq' ? [front!.blob] : [front!.blob, back!.blob];
      const enhancedSides: Blob[] = [];
      for (const s of rawSides) {
        if (filter === 'original') {
          enhancedSides.push(s);
        } else {
          const out = await applyScanFilter(s, filter);
          enhancedSides.push(out.blob);
          URL.revokeObjectURL(out.url);
        }
      }

      const { pdfBlob, pagePreviewBlob, width, height } = await buildIdCardPdf(enhancedSides, mode);
      const previewUrl = URL.createObjectURL(pagePreviewBlob);
      const pdfUrl = URL.createObjectURL(pdfBlob);
      const idsFolder = folders.find((f) => f.id === 'ids')?.id ?? folders[0]?.id ?? 'ids';
      const now = Date.now();
      const docTitle = title.trim() || defaultDocTitle('ID Card');

      const doc: DocumentItem = {
        id: createId('doc'),
        title: docTitle,
        folderId: idsFolder,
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
        sourceType: 'idcard',
      };

      onSaveDocument(doc);
      onNotify(`Saved "${docTitle}" to IDs folder.`, 'success');
      onClose();
    } catch {
      onNotify('Failed to generate ID Card PDF.', 'error');
    } finally {
      setBuilding(false);
    }
  };

  const renderSlotCard = (slot: 'front' | 'back', label: string, asset: SideAsset | null) => (
    <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#2A334A] bg-slate-50 dark:bg-[#14192D]/80 p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </span>
        {asset && (
          <button
            type="button"
            onClick={() => {
              URL.revokeObjectURL(asset.url);
              if (slot === 'front') setFront(null);
              else setBack(null);
            }}
            className="text-xs font-semibold text-rose-500 hover:underline inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" /> Retake
          </button>
        )}
      </div>

      {asset ? (
        <div className="aspect-[1.58/1] w-full rounded-xl overflow-hidden bg-white border border-slate-200 dark:border-[#2A334A]">
          <img src={asset.url} alt={label} className="w-full h-full object-contain" />
        </div>
      ) : (
        <div className="aspect-[1.58/1] w-full rounded-xl border-2 border-dashed border-slate-300 dark:border-[#2A334A] flex flex-col items-center justify-center gap-2.5 p-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCapturingSlot(slot)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition-colors"
            >
              <Camera className="w-3.5 h-3.5" /> Camera
            </button>
            <button
              type="button"
              onClick={() => handlePickFile(slot)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#232B42] border border-[#E2E8F0] dark:border-[#2A334A] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold transition-colors"
            >
              <Upload className="w-3.5 h-3.5" /> Upload
            </button>
          </div>
          <span className="text-[11px] text-slate-400">Capture or upload {label.toLowerCase()}</span>
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />

      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#1C2337] border border-[#E2E8F0] dark:border-[#2A334A] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-scale-in">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#2A334A] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-cyanaccent-50 dark:bg-cyanaccent-500/15 flex items-center justify-center text-cyanaccent-600 dark:text-cyanaccent-400">
              <CreditCard className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">ID Card Scanner</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Centered on A4 PDF &amp; auto-saved into IDs folder
              </p>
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

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1">
          {capturingSlot ? (
            <div className="flex flex-col items-center gap-4">
              <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black relative">
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                <div className="pointer-events-none absolute inset-6 md:inset-10 rounded-xl border-2 border-dashed border-cyanaccent-400/90" />
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setCapturingSlot(null)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#232B42]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCaptureShot}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
                >
                  <Camera className="w-4 h-4" />
                  Capture {capturingSlot === 'front' ? 'Front' : 'Back'}
                </button>
              </div>
            </div>
          ) : !mode ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-2">
              <button
                type="button"
                onClick={() => setMode('1sq')}
                className="group p-5 rounded-2xl border-2 border-[#E2E8F0] dark:border-[#2A334A] hover:border-brand-500 bg-slate-50/50 dark:bg-[#14192D]/60 text-left transition-all"
              >
                <div className="w-full aspect-[3/4] max-h-40 rounded-xl bg-white dark:bg-[#232B42] border border-slate-200 dark:border-[#2A334A] flex items-center justify-center mb-4 p-4">
                  <div className="w-24 h-14 rounded-md border-2 border-brand-500/70 bg-brand-50 dark:bg-brand-500/15 flex items-center justify-center text-[10px] font-bold text-brand-600 dark:text-brand-300">
                    1 SIDE
                  </div>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400">
                  1 Side <span className="text-xs font-semibold text-slate-400">(1 sq)</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Centers a single card neatly on one A4 PDF page with clean margins.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('2sq')}
                className="group p-5 rounded-2xl border-2 border-[#E2E8F0] dark:border-[#2A334A] hover:border-cyanaccent-500 bg-slate-50/50 dark:bg-[#14192D]/60 text-left transition-all"
              >
                <div className="w-full aspect-[3/4] max-h-40 rounded-xl bg-white dark:bg-[#232B42] border border-slate-200 dark:border-[#2A334A] flex flex-col items-center justify-center gap-2.5 mb-4 p-4">
                  <div className="w-24 h-11 rounded-md border-2 border-cyanaccent-500/70 bg-cyanaccent-50 dark:bg-cyanaccent-500/15 flex items-center justify-center text-[10px] font-bold text-cyanaccent-600 dark:text-cyanaccent-300">
                    FRONT
                  </div>
                  <div className="w-24 h-11 rounded-md border-2 border-cyanaccent-500/70 bg-cyanaccent-50 dark:bg-cyanaccent-500/15 flex items-center justify-center text-[10px] font-bold text-cyanaccent-600 dark:text-cyanaccent-300">
                    BACK
                  </div>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-cyanaccent-600 dark:group-hover:text-cyanaccent-400">
                  2 Sides <span className="text-xs font-semibold text-slate-400">(2 sq)</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Stitches Front &amp; Back vertically onto one centered A4 PDF page.
                </p>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setMode(null)}
                  className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  ← Change layout ({mode === '1sq' ? '1 Side' : '2 Sides'})
                </button>
                <div className="flex items-center gap-1.5">
                  {(['magic', 'color', 'bw', 'original'] as FilterType[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFilter(f)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                        filter === f
                          ? 'bg-brand-600 border-brand-600 text-white'
                          : 'border-[#E2E8F0] dark:border-[#2A334A] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {f === 'magic' ? (
                        <span className="inline-flex items-center gap-1">
                          <Sparkles className="w-2.5 h-2.5" /> Magic
                        </span>
                      ) : f === 'color' ? (
                        'Color'
                      ) : f === 'bw' ? (
                        'B&W'
                      ) : (
                        'Orig'
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className={`grid gap-4 ${mode === '2sq' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 max-w-md mx-auto'}`}>
                {renderSlotCard('front', mode === '1sq' ? 'ID Card Side' : 'Front Side', front)}
                {mode === '2sq' && renderSlotCard('back', 'Back Side', back)}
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
          )}
        </div>

        {/* Footer */}
        {mode && !capturingSlot && (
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
              disabled={!isReady || building}
              onClick={handleCreatePdf}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white"
            >
              {building ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {building ? 'Generating...' : 'Save to IDs'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
