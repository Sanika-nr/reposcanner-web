import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ScanText,
  Copy,
  Check,
  Download,
  Upload,
  Camera,
  SwitchCamera,
  Loader2,
  BookmarkPlus,
} from 'lucide-react';
import { DocumentItem, Folder } from '../types';
import { runOcrOnImages } from '../utils/ocrUtils';
import { applyScanFilter, canvasToBlob, renderTextNoteImage } from '../utils/imageFilters';
import { generatePdfFromImages } from '../utils/pdfUtils';
import { createId, defaultDocTitle, sanitizeFilename, triggerDownloadBlob } from '../utils/format';

interface OcrModalProps {
  /** If provided, immediately runs OCR on this document's pages and updates its ocrText */
  targetDoc?: DocumentItem | null;
  folders: Folder[];
  onClose: () => void;
  onUpdateDocOcr?: (docId: string, ocrText: string) => void;
  onSaveAsNewDoc?: (doc: DocumentItem) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const OcrModal: React.FC<OcrModalProps> = ({
  targetDoc,
  folders,
  onClose,
  onUpdateDocOcr,
  onSaveAsNewDoc,
  onNotify,
}) => {
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState(0);
  const [text, setText] = useState(targetDoc?.ocrText || '');
  const [hasResult, setHasResult] = useState(Boolean(targetDoc?.ocrText));
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState(targetDoc?.title || defaultDocTitle('OCR Text'));

  // Camera state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const startedRef = useRef(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  };

  useEffect(() => {
    if (!cameraOpen) {
      stopCamera();
      return;
    }
    let cancelled = false;
    (async () => {
      setError(null);
      setCameraReady(false);
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Camera is not available on this device. Upload an image instead.');
        setCameraOpen(false);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 1920 }, height: { ideal: 1080 } },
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
          setCameraReady(true);
        }
      } catch {
        if (!cancelled) {
          setError('Camera permission denied. Please allow camera access or upload an image.');
          setCameraOpen(false);
        }
      }
    })();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [cameraOpen, facingMode]);

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const executeOcr = async (images: (string | Blob)[], docToUpdate?: DocumentItem | null) => {
    setRunning(true);
    setError(null);
    setProgress(0.05);
    setStatus('Preparing text recognition...');
    try {
      const { combinedText } = await runOcrOnImages(images, (info) => {
        setStatus(info.status);
        setProgress(info.progress);
      });
      setText(combinedText);
      setHasResult(true);
      if (docToUpdate && onUpdateDocOcr) {
        onUpdateDocOcr(docToUpdate.id, combinedText);
      }
      if (!combinedText) {
        onNotify('No readable text was detected.', 'info');
      } else {
        onNotify('Text extracted successfully!', 'success');
      }
    } catch {
      setError('OCR failed. Make sure the image is clear and try again.');
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    if (targetDoc && !startedRef.current) {
      startedRef.current = true;
      executeOcr(
        targetDoc.pages.map((p) => p.previewUrl),
        targetDoc
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetDoc]);

  const handleCaptureCamera = async () => {
    const video = videoRef.current;
    if (!video || !cameraReady) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
    const rawBlob = await canvasToBlob(canvas, 'image/jpeg', 0.94);
    stopCamera();
    setCameraOpen(false);
    setSourceName(defaultDocTitle('OCR Text'));
    // Pre-enhance with high-contrast B&W/Magic AI for sharper OCR accuracy
    const enhanced = await applyScanFilter(rawBlob, 'super', { maxDim: 1800, quality: 0.92 });
    try {
      await executeOcr([enhanced.blob]);
    } finally {
      URL.revokeObjectURL(enhanced.url);
    }
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setCameraOpen(false);
    setSourceName(files[0].name.replace(/\.[^/.]+$/, '') || defaultDocTitle('OCR Text'));
    executeOcr(files);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotify('Copied extracted text to clipboard.', 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Clipboard copy failed. Select text manually.', 'error');
    }
  };

  const handleDownloadTxt = () => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    triggerDownloadBlob(blob, `${sanitizeFilename(sourceName)}.txt`);
  };

  const handleSaveToLibrary = async () => {
    if (!onSaveAsNewDoc || !text.trim()) return;
    try {
      const note = await renderTextNoteImage(sourceName, text);
      const pdfBlob = await generatePdfFromImages([note.blob], { fitMode: 'full', autoOrientation: false });
      const pdfUrl = URL.createObjectURL(pdfBlob);
      const now = Date.now();
      const notesFolder = folders.find((f) => f.id === 'notes')?.id ?? folders[0]?.id ?? 'notes';

      const doc: DocumentItem = {
        id: createId('doc'),
        title: sourceName,
        folderId: notesFolder,
        createdAt: now,
        updatedAt: now,
        pages: [
          {
            id: createId('pg'),
            originalUrl: note.url,
            previewUrl: note.url,
            width: note.width,
            height: note.height,
            filter: 'original',
            filterCache: { original: note.url },
            originalBlob: note.blob,
          },
        ],
        pdfUrl,
        pdfBlob,
        thumbnailUrl: note.url,
        ocrText: text,
        activeFilter: 'original',
        sourceType: 'ocr-note',
      };
      onSaveAsNewDoc(doc);
      onNotify(`Saved "${sourceName}" to Library.`, 'success');
      onClose();
    } catch {
      onNotify('Failed to save text note to Library.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-[75] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleUpload}
        className="hidden"
      />
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#1C2337] border border-[#E2E8F0] dark:border-[#2A334A] shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-scale-in">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#2A334A] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-violet-50 dark:bg-[#2E2952] flex items-center justify-center text-violet-600 dark:text-[#A9A4FF]">
              <ScanText className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Extract Text (OCR)</h2>
              {targetDoc && (
                <p className="text-xs text-slate-500 dark:text-[#8E98B3] truncate max-w-[300px]">
                  {targetDoc.title}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-[#28314A]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs sm:text-sm text-rose-700 dark:text-rose-300 mb-4">
              {error}
            </div>
          )}

          {cameraOpen && !running && (
            <div className="flex flex-col items-center gap-4">
              <div className="relative w-full aspect-[4/3] sm:aspect-video rounded-2xl overflow-hidden bg-black border border-[#2A334A]">
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                <div className="pointer-events-none absolute inset-5 rounded-xl border-2 border-dashed border-[#98A2FF]/80" />
                {!cameraReady && (
                  <div className="absolute inset-0 flex items-center justify-center text-slate-300 text-xs">
                    <Loader2 className="w-5 h-5 animate-spin mr-2" /> Starting camera...
                  </div>
                )}
              </div>
              <div className="flex items-center justify-center gap-3 w-full">
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setCameraOpen(false);
                  }}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-[#232B42] text-slate-700 dark:text-[#E2E6F5]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!cameraReady}
                  onClick={handleCaptureCamera}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#98A2FF] hover:bg-[#AAB2FF] disabled:opacity-50 text-[#0F1322] text-sm font-bold shadow-sm"
                >
                  <Camera className="w-4 h-4" />
                  Capture &amp; Extract
                </button>
                <button
                  type="button"
                  onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                  className="w-10 h-10 rounded-xl flex items-center justify-center bg-slate-100 dark:bg-[#232B42] text-slate-700 dark:text-[#E2E6F5]"
                  aria-label="Flip camera"
                >
                  <SwitchCamera className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {!cameraOpen && !running && !hasResult && !targetDoc && (
            <div className="py-8 text-center">
              <div className="w-16 h-16 mx-auto rounded-full bg-violet-50 dark:bg-[#2E2952] flex items-center justify-center mb-4">
                <ScanText className="w-8 h-8 text-violet-600 dark:text-[#A9A4FF]" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Scan or upload to extract text</h3>
              <p className="text-xs text-slate-500 dark:text-[#8E98B3] mt-1 mb-6 max-w-sm mx-auto">
                Capture printed pages, receipts, or notes with your camera or pick images from your device.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#98A2FF] hover:bg-[#AAB2FF] text-[#0F1322] text-sm font-bold shadow-sm transition-colors"
                >
                  <Camera className="w-4 h-4" />
                  Use Camera
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3D399C] hover:bg-[#4B48B5] text-white text-sm font-semibold shadow-sm transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  Select Images
                </button>
              </div>
            </div>
          )}

          {running && (
            <div className="py-10 flex flex-col items-center justify-center">
              <Loader2 className="w-10 h-10 text-[#3D399C] dark:text-[#98A2FF] animate-spin mb-4" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 mb-1 capitalize">
                {status || 'Recognizing text...'}
              </p>
              <p className="text-xs text-slate-500 dark:text-[#8E98B3] mb-4">{Math.round(progress * 100)}%</p>
              <div className="w-full max-w-sm h-2.5 rounded-full bg-slate-200 dark:bg-[#2A334A] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#3D399C] to-[#98A2FF] transition-all duration-300"
                  style={{ width: `${Math.max(5, Math.round(progress * 100))}%` }}
                />
              </div>
            </div>
          )}

          {!cameraOpen && !running && hasResult && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 dark:text-[#8E98B3] uppercase tracking-wide">
                  Extracted Text
                </span>
                <span className="text-xs text-slate-400">{text.length} characters</span>
              </div>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={12}
                placeholder="No readable text was detected in the image."
                className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-[#14192D] border border-[#E2E8F0] dark:border-[#2A334A] text-sm text-slate-800 dark:text-slate-100 font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#98A2FF]/30 resize-y"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        {!cameraOpen && !running && hasResult && (
          <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#14192D]/80 border-t border-[#E2E8F0] dark:border-[#2A334A] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              {!targetDoc && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setHasResult(false);
                      setCameraOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#232B42]"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#232B42]"
                  >
                    Upload
                  </button>
                </>
              )}
              {!targetDoc && onSaveAsNewDoc && text.trim() && (
                <button
                  type="button"
                  onClick={handleSaveToLibrary}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#E0F7FC] dark:bg-[#193A49] text-[#0284C7] dark:text-[#22C3E6]"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Save to Library
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!text.trim()}
                onClick={handleDownloadTxt}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#232B42] border border-[#E2E8F0] dark:border-[#2A334A] hover:bg-slate-100 dark:hover:bg-[#2C3652] text-slate-700 dark:text-slate-200 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                Download .TXT
              </button>
              <button
                type="button"
                disabled={!text.trim()}
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#3D399C] hover:bg-[#4B48B5] text-white disabled:opacity-50"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied!' : 'Copy All'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
