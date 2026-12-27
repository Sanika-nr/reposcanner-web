import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  BookOpen,
  Upload,
  Camera,
  Check,
  Loader2,
  Trash2,
  GripVertical,
} from 'lucide-react';
import { DocumentItem, Folder } from '../../types';
import { canvasToBlob, splitImageVertically } from '../../utils/imageFilters';
import { blobsToScannedPages, generatePdfFromImages } from '../../utils/pdfUtils';
import { createId, defaultDocTitle } from '../../utils/format';

interface BookSplitModalProps {
  folders: Folder[];
  onClose: () => void;
  onSaveDocument: (doc: DocumentItem) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type SplitMode = null | 'spread' | 'separate';

interface SeparateSpread {
  id: string;
  leftBlob: Blob | null;
  leftUrl: string | null;
  rightBlob: Blob | null;
  rightUrl: string | null;
}

export const BookSplitModal: React.FC<BookSplitModalProps> = ({
  folders,
  onClose,
  onSaveDocument,
  onNotify,
}) => {
  const [mode, setMode] = useState<SplitMode>(null);
  const [title, setTitle] = useState(defaultDocTitle('Book Scan'));
  const [building, setBuilding] = useState(false);

  // Single Spread state
  const [spreadBlob, setSpreadBlob] = useState<Blob | null>(null);
  const [spreadUrl, setSpreadUrl] = useState<string | null>(null);
  const [dividerRatio, setDividerRatio] = useState(0.5);
  const [draggingDivider, setDraggingDivider] = useState(false);
  const spreadContainerRef = useRef<HTMLDivElement>(null);

  // Separate capture state
  const [spreads, setSpreads] = useState<SeparateSpread[]>([
    { id: createId('sp'), leftBlob: null, leftUrl: null, rightBlob: null, rightUrl: null },
  ]);
  const [activeTarget, setActiveTarget] = useState<{ spreadIdx: number; side: 'left' | 'right' } | null>(null);

  // Webcam state
  const [cameraFor, setCameraFor] = useState<'spread' | { spreadIdx: number; side: 'left' | 'right' } | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (spreadUrl) URL.revokeObjectURL(spreadUrl);
      spreads.forEach((s) => {
        if (s.leftUrl) URL.revokeObjectURL(s.leftUrl);
        if (s.rightUrl) URL.revokeObjectURL(s.rightUrl);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!cameraFor) {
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
        onNotify('Unable to access camera. Please upload an image instead.', 'error');
        setCameraFor(null);
      }
    })();
    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [cameraFor, onNotify]);

  const assignSeparateBlob = (spreadIdx: number, side: 'left' | 'right', blob: Blob) => {
    const url = URL.createObjectURL(blob);
    setSpreads((prev) =>
      prev.map((sp, i) => {
        if (i !== spreadIdx) return sp;
        if (side === 'left') {
          if (sp.leftUrl) URL.revokeObjectURL(sp.leftUrl);
          return { ...sp, leftBlob: blob, leftUrl: url };
        }
        if (sp.rightUrl) URL.revokeObjectURL(sp.rightUrl);
        return { ...sp, rightBlob: blob, rightUrl: url };
      })
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (mode === 'spread') {
      if (spreadUrl) URL.revokeObjectURL(spreadUrl);
      setSpreadBlob(file);
      setSpreadUrl(URL.createObjectURL(file));
      setDividerRatio(0.5);
    } else if (activeTarget) {
      assignSeparateBlob(activeTarget.spreadIdx, activeTarget.side, file);
      setActiveTarget(null);
    }
  };

  const handleCameraCapture = async () => {
    if (!videoRef.current || !cameraFor) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 1280;
    canvas.height = videoRef.current.videoHeight || 720;
    canvas.getContext('2d')!.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.94);
    if (cameraFor === 'spread') {
      if (spreadUrl) URL.revokeObjectURL(spreadUrl);
      setSpreadBlob(blob);
      setSpreadUrl(URL.createObjectURL(blob));
      setDividerRatio(0.5);
    } else {
      assignSeparateBlob(cameraFor.spreadIdx, cameraFor.side, blob);
    }
    setCameraFor(null);
  };

  const handleDividerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingDivider || !spreadContainerRef.current) return;
    const rect = spreadContainerRef.current.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    setDividerRatio(Math.max(0.15, Math.min(0.85, ratio)));
  };

  const orderedSeparateBlobs = (): Blob[] => {
    const out: Blob[] = [];
    spreads.forEach((s) => {
      if (s.leftBlob) out.push(s.leftBlob);
      if (s.rightBlob) out.push(s.rightBlob);
    });
    return out;
  };

  const canBuild =
    mode === 'spread' ? Boolean(spreadBlob) : mode === 'separate' ? orderedSeparateBlobs().length > 0 : false;

  const handleBuildPdf = async () => {
    if (!canBuild || building) return;
    setBuilding(true);
    try {
      let pageBlobs: Blob[] = [];
      if (mode === 'spread' && spreadBlob) {
        const { left, right } = await splitImageVertically(spreadBlob, dividerRatio);
        pageBlobs = [left.blob, right.blob];
      } else {
        pageBlobs = orderedSeparateBlobs();
      }

      const pages = await blobsToScannedPages(pageBlobs, 'magic');
      const pdfBlob = await generatePdfFromImages(pages.map((p) => p.previewUrl));
      const pdfUrl = URL.createObjectURL(pdfBlob);
      const notesFolder = folders.find((f) => f.id === 'notes')?.id ?? folders[0]?.id ?? 'notes';
      const now = Date.now();
      const docTitle = title.trim() || defaultDocTitle('Book Scan');

      const doc: DocumentItem = {
        id: createId('doc'),
        title: docTitle,
        folderId: notesFolder,
        createdAt: now,
        updatedAt: now,
        pages,
        pdfUrl,
        pdfBlob,
        thumbnailUrl: pages[0]?.previewUrl ?? '',
        ocrText: '',
        activeFilter: 'magic',
        sourceType: 'booksplit',
      };

      onSaveDocument(doc);
      onNotify(`Saved "${docTitle}" (${pages.length} pages) to Library.`, 'success');
      onClose();
    } catch {
      onNotify('Failed to build Book Split PDF.', 'error');
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <input ref={fileRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />

      <div className="w-full max-w-3xl rounded-2xl bg-white dark:bg-[#1C2337] border border-[#E2E8F0] dark:border-[#2A334A] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-scale-in">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#2A334A] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <BookOpen className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Book Split</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Orders pages strictly Left → Right into one PDF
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
          {cameraFor ? (
            <div className="flex flex-col items-center gap-4">
              <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black relative">
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                {cameraFor === 'spread' && (
                  <div className="pointer-events-none absolute inset-y-4 left-1/2 -translate-x-1/2 w-0.5 bg-cyanaccent-400/90" />
                )}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setCameraFor(null)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-[#232B42] text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCameraCapture}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                >
                  <Camera className="w-4 h-4" />
                  {cameraFor === 'spread'
                    ? 'Capture Spread'
                    : `Capture ${cameraFor.side === 'left' ? 'Left' : 'Right'} Page`}
                </button>
              </div>
            </div>
          ) : !mode ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-2">
              <button
                type="button"
                onClick={() => setMode('spread')}
                className="group p-5 rounded-2xl border-2 border-[#E2E8F0] dark:border-[#2A334A] hover:border-emerald-500 bg-slate-50/50 dark:bg-[#14192D]/60 text-left transition-all"
              >
                <div className="w-full h-32 rounded-xl bg-white dark:bg-[#232B42] border border-slate-200 dark:border-[#2A334A] flex items-center justify-center p-4 mb-4">
                  <div className="w-full max-w-[180px] h-20 rounded-md border-2 border-emerald-500/70 flex overflow-hidden">
                    <div className="flex-1 bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center text-[11px] font-bold text-emerald-700 dark:text-emerald-300 border-r-2 border-dashed border-emerald-500">
                      LEFT
                    </div>
                    <div className="flex-1 bg-emerald-50/60 dark:bg-emerald-500/10 flex items-center justify-center text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      RIGHT
                    </div>
                  </div>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                  Single Spread (Auto-Split)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Upload or capture an open book spread and drag the vertical divider line between Left &amp; Right.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('separate')}
                className="group p-5 rounded-2xl border-2 border-[#E2E8F0] dark:border-[#2A334A] hover:border-brand-500 bg-slate-50/50 dark:bg-[#14192D]/60 text-left transition-all"
              >
                <div className="w-full h-32 rounded-xl bg-white dark:bg-[#232B42] border border-slate-200 dark:border-[#2A334A] flex items-center justify-center gap-3 p-4 mb-4">
                  <div className="w-16 h-20 rounded-md border-2 border-brand-500/70 bg-brand-50 dark:bg-brand-500/15 flex items-center justify-center text-[10px] font-bold text-brand-600 dark:text-brand-300">
                    L1
                  </div>
                  <span className="text-slate-400 font-bold">→</span>
                  <div className="w-16 h-20 rounded-md border-2 border-brand-500/70 bg-brand-50 dark:bg-brand-500/15 flex items-center justify-center text-[10px] font-bold text-brand-600 dark:text-brand-300">
                    R1
                  </div>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400">
                  Capture Left &amp; Right Separately
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Guided flow for multiple spreads, ordered strictly Left 1, Right 1, Left 2, Right 2...
                </p>
              </button>
            </div>
          ) : mode === 'spread' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setMode(null)}
                  className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  ← Change mode
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCameraFor('spread')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
                  >
                    <Camera className="w-3.5 h-3.5" /> Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#232B42] hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <Upload className="w-3.5 h-3.5" /> {spreadUrl ? 'Replace' : 'Upload Spread'}
                  </button>
                </div>
              </div>

              {spreadUrl ? (
                <div className="space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Drag the vertical center handle to align the spine between Left and Right pages ({Math.round(dividerRatio * 100)}%).
                  </p>
                  <div className="w-full flex justify-center rounded-xl bg-slate-900 border border-[#E2E8F0] dark:border-[#2A334A] p-2">
                    <div
                      ref={spreadContainerRef}
                      onPointerMove={handleDividerPointerMove}
                      onPointerUp={() => setDraggingDivider(false)}
                      onPointerCancel={() => setDraggingDivider(false)}
                      className="relative inline-block overflow-hidden rounded-lg select-none touch-none"
                    >
                      <img src={spreadUrl} alt="Book spread" className="block max-h-[50vh] w-auto max-w-full" />
                      {/* Left & Right subtle badges */}
                      <span className="pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded-md bg-emerald-600/90 text-white text-[10px] font-bold">
                        LEFT PAGE (1)
                      </span>
                      <span className="pointer-events-none absolute top-2 right-2 px-2 py-0.5 rounded-md bg-brand-600/90 text-white text-[10px] font-bold">
                        RIGHT PAGE (2)
                      </span>
                      {/* Draggable Vertical Center Divider */}
                      <div
                        onPointerDown={(e) => {
                          e.currentTarget.setPointerCapture(e.pointerId);
                          setDraggingDivider(true);
                        }}
                        style={{ left: `${dividerRatio * 100}%` }}
                        className="absolute inset-y-0 -translate-x-1/2 w-8 cursor-col-resize flex items-center justify-center group"
                      >
                        <div className="h-full w-[3px] bg-cyanaccent-400 shadow-[0_0_8px_rgba(14,165,233,0.9)]" />
                        <div className="absolute w-7 h-10 rounded-full bg-white dark:bg-[#14192D] border-2 border-cyanaccent-500 shadow-lg flex items-center justify-center text-cyanaccent-600">
                          <GripVertical className="w-4 h-4" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-14 rounded-2xl border-2 border-dashed border-slate-300 dark:border-[#2A334A] text-center">
                  <BookOpen className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Upload or capture an open book spread
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    You can fine-tune the center split line before saving.
                  </p>
                </div>
              )}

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
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setMode(null)}
                  className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  ← Change mode
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSpreads((prev) => [
                      ...prev,
                      { id: createId('sp'), leftBlob: null, leftUrl: null, rightBlob: null, rightUrl: null },
                    ])
                  }
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100"
                >
                  + Add Spread
                </button>
              </div>

              <div className="space-y-3">
                {spreads.map((sp, idx) => (
                  <div
                    key={sp.id}
                    className="p-3.5 rounded-2xl border border-[#E2E8F0] dark:border-[#2A334A] bg-slate-50/70 dark:bg-[#14192D]/60"
                  >
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        Spread {idx + 1} (Pages {idx * 2 + 1} &amp; {idx * 2 + 2})
                      </span>
                      {spreads.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSpreads((prev) => {
                              const rem = prev[idx];
                              if (rem?.leftUrl) URL.revokeObjectURL(rem.leftUrl);
                              if (rem?.rightUrl) URL.revokeObjectURL(rem.rightUrl);
                              return prev.filter((_, i) => i !== idx);
                            })
                          }
                          className="text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 p-1 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {(['left', 'right'] as const).map((side) => {
                        const url = side === 'left' ? sp.leftUrl : sp.rightUrl;
                        return (
                          <div
                            key={side}
                            className="rounded-xl border border-slate-200 dark:border-[#2A334A] bg-white dark:bg-[#232B42] p-2.5 flex flex-col gap-2"
                          >
                            <span className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                              {side === 'left' ? `Left ${idx + 1}` : `Right ${idx + 1}`}
                            </span>
                            {url ? (
                              <img
                                src={url}
                                alt={`${side} page ${idx + 1}`}
                                className="h-28 w-full object-contain rounded-lg bg-slate-50 dark:bg-[#14192D]"
                              />
                            ) : (
                              <div className="h-28 rounded-lg border-2 border-dashed border-slate-200 dark:border-[#2A334A] flex items-center justify-center text-[11px] text-slate-400">
                                Empty
                              </div>
                            )}
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => setCameraFor({ spreadIdx: idx, side })}
                                className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-semibold"
                              >
                                <Camera className="w-3 h-3" /> Capture
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTarget({ spreadIdx: idx, side });
                                  fileRef.current?.click();
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                              >
                                <Upload className="w-3 h-3" /> Upload
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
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
        {mode && !cameraFor && (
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
              disabled={!canBuild || building}
              onClick={handleBuildPdf}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white"
            >
              {building ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {building ? 'Building PDF...' : 'Build Book PDF'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
