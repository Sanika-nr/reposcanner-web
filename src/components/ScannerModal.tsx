import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  X,
  Camera,
  Upload,
  Crop,
  Sparkles,
  Check,
  Trash2,
  ChevronLeft,
  ChevronRight,
  SwitchCamera,
  Maximize2,
  Loader2,
  Plus,
  RotateCw,
  ScanSearch,
  Eye,
  Wand2,
} from 'lucide-react';
import { DocumentItem, DraftPage, FilterType, Folder, QuadPoints, ScannedPage } from '../types';
import { FILTER_OPTIONS } from '../constants';
import {
  applyScanFilter,
  canvasToBlob,
  defaultQuad,
  perspectiveCropBlob,
  rotateBlob90,
} from '../utils/imageFilters';
import {
  areQuadsStable,
  detectDocumentQuadFromBlob,
  detectDocumentQuadFromSource,
  lerpQuad,
} from '../utils/autoDetect';
import { generatePdfFromImages } from '../utils/pdfUtils';
import { createId, defaultDocTitle } from '../utils/format';
import { CropCanvas } from './CropCanvas';
import { SaveDocumentModal } from './SaveDocumentModal';

interface ScannerModalProps {
  folders: Folder[];
  defaultFolderId?: string;
  onClose: () => void;
  onSaveDocument: (doc: DocumentItem) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type Step = 'capture' | 'crop' | 'review';

export const ScannerModal: React.FC<ScannerModalProps> = ({
  folders,
  defaultFolderId = 'notes',
  onClose,
  onSaveDocument,
  onNotify,
}) => {
  const [step, setStep] = useState<Step>('capture');
  const [pages, setPages] = useState<DraftPage[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [workingQuad, setWorkingQuad] = useState<QuadPoints>(defaultQuad());

  // Upgraded Scanner states
  const [autoScan, setAutoScan] = useState(true);
  const [captureFilter, setCaptureFilter] = useState<FilterType>('magic');
  const [detectedQuad, setDetectedQuad] = useState<QuadPoints | null>(null);
  const [stabilityPct, setStabilityPct] = useState(0); // 0..100 for auto-capture ring/bar
  const [flashEffect, setFlashEffect] = useState(false);
  const [comparingOriginal, setComparingOriginal] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const detectWorkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pagesRef = useRef<DraftPage[]>([]);
  pagesRef.current = pages;

  // Refs for stable auto-scan loop
  const stableStartRef = useRef<number | null>(null);
  const lastStableQuadRef = useRef<QuadPoints | null>(null);
  const smoothQuadRef = useRef<QuadPoints | null>(null);
  const capturingRef = useRef(false);
  const autoScanCooldownRef = useRef(0);

  // Clean up object URLs on unmount if user cancels
  const committedRef = useRef(false);
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (!committedRef.current) {
        pagesRef.current.forEach((p) => {
          URL.revokeObjectURL(p.rawUrl);
          if (p.croppedUrl !== p.rawUrl) URL.revokeObjectURL(p.croppedUrl);
          if (p.previewUrl !== p.croppedUrl && p.previewUrl !== p.rawUrl) URL.revokeObjectURL(p.previewUrl);
        });
      }
    };
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
    setDetectedQuad(null);
    setStabilityPct(0);
    stableStartRef.current = null;
    lastStableQuadRef.current = null;
    smoothQuadRef.current = null;
  }, []);

  // Manage live webcam stream when on capture step
  useEffect(() => {
    if (step !== 'capture') {
      stopCamera();
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      setCameraError(null);
      setCameraReady(false);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera API is unavailable in this browser. Upload photos instead.');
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
          setCameraError('Unable to access camera. Check browser permissions or upload images directly.');
        }
      }
    };

    startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [step, facingMode, stopCamera]);

  const addBlobAsPage = useCallback(
    async (rawBlob: Blob, filter: FilterType, autoQuad?: QuadPoints | null) => {
      const rawUrl = URL.createObjectURL(rawBlob);
      const quadToUse: QuadPoints = autoQuad
        ? (autoQuad.map((p) => ({ ...p })) as QuadPoints)
        : [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 0, y: 1 },
          ];

      let croppedBlob = rawBlob;
      let croppedUrl = rawUrl;
      if (autoQuad) {
        const warped = await perspectiveCropBlob(rawBlob, autoQuad);
        croppedBlob = warped.blob;
        croppedUrl = URL.createObjectURL(croppedBlob);
      }

      const enhanced = await applyScanFilter(croppedBlob, filter);
      const page: DraftPage = {
        id: createId('draft'),
        rawUrl,
        rawBlob,
        croppedUrl,
        croppedBlob,
        previewUrl: enhanced.url,
        previewBlob: enhanced.blob,
        filter,
        quad: quadToUse,
        width: enhanced.width,
        height: enhanced.height,
      };
      return page;
    },
    []
  );

  const captureFrameInternal = useCallback(
    async (autoQuad: QuadPoints | null, skipToReview: boolean) => {
      const video = videoRef.current;
      if (!video || !cameraReady || capturingRef.current || processing) return;
      capturingRef.current = true;
      setProcessing(true);
      setFlashEffect(true);
      setTimeout(() => setFlashEffect(false), 180);

      try {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth || 1280;
        canvas.height = video.videoHeight || 720;
        canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
        const blob = await canvasToBlob(canvas, 'image/jpeg', 0.94);

        const newPage = await addBlobAsPage(blob, captureFilter, autoQuad);
        setPages((prev) => {
          const next = [...prev, newPage];
          setActiveIdx(next.length - 1);
          return next;
        });

        if (skipToReview) {
          onNotify('Document auto-captured & enhanced!', 'success');
          setStep('review');
        } else {
          // If manual shot, run auto-detect once to pre-position crop corners smartly!
          const detected = autoQuad ?? (await detectDocumentQuadFromBlob(blob))?.quad ?? null;
          setWorkingQuad(detected ?? defaultQuad());
          setStep('crop');
        }
      } catch {
        onNotify('Failed to capture image from camera.', 'error');
      } finally {
        setProcessing(false);
        capturingRef.current = false;
        autoScanCooldownRef.current = Date.now() + 1800;
      }
    },
    [cameraReady, processing, addBlobAsPage, captureFilter, onNotify]
  );

  // Real-time Auto-Scan edge detection loop
  useEffect(() => {
    if (step !== 'capture' || !cameraReady || !autoScan || processing) {
      setDetectedQuad(null);
      setStabilityPct(0);
      stableStartRef.current = null;
      lastStableQuadRef.current = null;
      smoothQuadRef.current = null;
      return;
    }

    if (!detectWorkCanvasRef.current) {
      detectWorkCanvasRef.current = document.createElement('canvas');
    }

    const HOLD_DURATION_MS = 1150;
    const interval = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || capturingRef.current) return;
      if (Date.now() < autoScanCooldownRef.current) return;

      const det = detectDocumentQuadFromSource(video, detectWorkCanvasRef.current!);
      if (!det || det.confidence < 0.55) {
        smoothQuadRef.current = null;
        lastStableQuadRef.current = null;
        stableStartRef.current = null;
        setDetectedQuad(null);
        setStabilityPct(0);
        return;
      }

      const smoothed = smoothQuadRef.current
        ? lerpQuad(smoothQuadRef.current, det.quad, 0.35)
        : det.quad;
      smoothQuadRef.current = smoothed;
      setDetectedQuad(smoothed);

      if (lastStableQuadRef.current && areQuadsStable(lastStableQuadRef.current, det.quad, 0.048)) {
        const start = stableStartRef.current ?? Date.now();
        stableStartRef.current = start;
        const pct = Math.min(100, Math.round(((Date.now() - start) / HOLD_DURATION_MS) * 100));
        setStabilityPct(pct);

        if (pct >= 100) {
          stableStartRef.current = null;
          lastStableQuadRef.current = null;
          setStabilityPct(0);
          captureFrameInternal(smoothed, true);
        }
      } else {
        lastStableQuadRef.current = det.quad;
        stableStartRef.current = Date.now();
        setStabilityPct(8);
      }
    }, 210);

    return () => window.clearInterval(interval);
  }, [step, cameraReady, autoScan, processing, captureFrameInternal]);

  // Draw live glowing detection polygon accurately mapped over the object-contain video frame
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video || step !== 'capture' || !cameraReady) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(1, Math.round(rect.width));
    const ch = Math.max(1, Math.round(rect.height));
    canvas.width = cw * dpr;
    canvas.height = ch * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    if (!detectedQuad || !video.videoWidth || !video.videoHeight) return;

    // Match object-contain video placement inside container
    const scale = Math.min(cw / video.videoWidth, ch / video.videoHeight);
    const drawW = video.videoWidth * scale;
    const drawH = video.videoHeight * scale;
    const offsetX = (cw - drawW) / 2;
    const offsetY = (ch - drawH) / 2;

    const pts = detectedQuad.map((p) => ({
      x: offsetX + p.x * drawW,
      y: offsetY + p.y * drawH,
    }));

    // Subtle shaded interior fill
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.closePath();

    const readyColor = stabilityPct >= 65 ? '#22C3E6' : '#98A2FF';
    ctx.fillStyle = stabilityPct >= 65 ? 'rgba(34, 195, 230, 0.16)' : 'rgba(152, 162, 255, 0.14)';
    ctx.fill();

    ctx.lineWidth = 3;
    ctx.strokeStyle = readyColor;
    ctx.shadowColor = readyColor;
    ctx.shadowBlur = 12;
    ctx.stroke();

    // Glowing corner dots
    ctx.shadowBlur = 0;
    pts.forEach((pt) => {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = readyColor;
      ctx.stroke();
    });
    ctx.restore();
  }, [detectedQuad, stabilityPct, step, cameraReady]);

  const handleManualCapture = () => {
    captureFrameInternal(autoScan ? detectedQuad : null, false);
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setProcessing(true);
    try {
      const added: DraftPage[] = [];
      for (const file of files) {
        const auto = autoScan ? await detectDocumentQuadFromBlob(file) : null;
        const page = await addBlobAsPage(file, captureFilter, auto && auto.confidence >= 0.62 ? auto.quad : null);
        added.push(page);
      }
      setPages((prev) => {
        const next = [...prev, ...added];
        setActiveIdx(prev.length);
        return next;
      });
      if (files.length === 1 && !autoScan) {
        const detected = await detectDocumentQuadFromBlob(files[0]);
        setWorkingQuad(detected?.quad ?? defaultQuad());
        setStep('crop');
      } else {
        setStep('review');
      }
      onNotify(
        `Added ${added.length} ${added.length === 1 ? 'page' : 'pages'} with ${
          FILTER_OPTIONS.find((f) => f.id === captureFilter)?.label
        }.`,
        'success'
      );
    } catch {
      onNotify('Could not process one or more selected images.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const currentPage = pages[activeIdx];

  const handleOpenCrop = () => {
    if (!currentPage) return;
    setWorkingQuad(currentPage.quad.map((p) => ({ ...p })) as QuadPoints);
    setStep('crop');
  };

  const handleAutoDetectInCrop = async () => {
    if (!currentPage) return;
    setProcessing(true);
    try {
      const det = await detectDocumentQuadFromBlob(currentPage.rawBlob);
      if (det && det.confidence >= 0.4) {
        setWorkingQuad(det.quad);
        onNotify('Document edges detected!', 'success');
      } else {
        setWorkingQuad(defaultQuad());
        onNotify('Could not detect clear edges — adjust corners manually.', 'info');
      }
    } finally {
      setProcessing(false);
    }
  };

  const handleApplyCrop = async () => {
    if (!currentPage) return;
    setProcessing(true);
    try {
      const cropped = await perspectiveCropBlob(currentPage.rawBlob, workingQuad);
      const croppedUrl = URL.createObjectURL(cropped.blob);
      const enhanced = await applyScanFilter(cropped.blob, currentPage.filter);

      setPages((prev) =>
        prev.map((p, idx) => {
          if (idx !== activeIdx) return p;
          if (p.croppedUrl !== p.rawUrl) URL.revokeObjectURL(p.croppedUrl);
          if (p.previewUrl !== p.croppedUrl && p.previewUrl !== p.rawUrl) URL.revokeObjectURL(p.previewUrl);
          return {
            ...p,
            croppedUrl,
            croppedBlob: cropped.blob,
            previewUrl: enhanced.url,
            previewBlob: enhanced.blob,
            quad: workingQuad.map((pt) => ({ ...pt })) as QuadPoints,
            width: enhanced.width,
            height: enhanced.height,
          };
        })
      );
      setStep('review');
    } catch {
      onNotify('Crop failed. Please adjust the corners inside the frame.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleRotatePage = async () => {
    if (!currentPage || processing) return;
    setProcessing(true);
    try {
      const rotated = await rotateBlob90(currentPage.croppedBlob);
      const rotatedRaw = await rotateBlob90(currentPage.rawBlob);
      const newRawUrl = URL.createObjectURL(rotatedRaw.blob);
      const newCroppedUrl = URL.createObjectURL(rotated.blob);
      const enhanced = await applyScanFilter(rotated.blob, currentPage.filter);

      setPages((prev) =>
        prev.map((p, idx) => {
          if (idx !== activeIdx) return p;
          URL.revokeObjectURL(p.rawUrl);
          if (p.croppedUrl !== p.rawUrl) URL.revokeObjectURL(p.croppedUrl);
          if (p.previewUrl !== p.croppedUrl && p.previewUrl !== p.rawUrl) URL.revokeObjectURL(p.previewUrl);
          return {
            ...p,
            rawUrl: newRawUrl,
            rawBlob: rotatedRaw.blob,
            croppedUrl: newCroppedUrl,
            croppedBlob: rotated.blob,
            previewUrl: enhanced.url,
            previewBlob: enhanced.blob,
            width: enhanced.width,
            height: enhanced.height,
            quad: [
              { x: 0, y: 0 },
              { x: 1, y: 0 },
              { x: 1, y: 1 },
              { x: 0, y: 1 },
            ],
          };
        })
      );
    } catch {
      onNotify('Failed to rotate page.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleChangeFilter = async (filter: FilterType, applyAll = false) => {
    if (!currentPage || processing) return;
    setProcessing(true);
    try {
      const indices = applyAll ? pages.map((_, i) => i) : [activeIdx];
      const updates = new Map<number, { previewUrl: string; previewBlob: Blob; width: number; height: number }>();

      for (const idx of indices) {
        const target = pages[idx];
        const enhanced = await applyScanFilter(target.croppedBlob, filter);
        updates.set(idx, {
          previewUrl: enhanced.url,
          previewBlob: enhanced.blob,
          width: enhanced.width,
          height: enhanced.height,
        });
      }

      setPages((prev) =>
        prev.map((p, idx) => {
          const upd = updates.get(idx);
          if (!upd) return p;
          if (p.previewUrl !== p.croppedUrl && p.previewUrl !== p.rawUrl) URL.revokeObjectURL(p.previewUrl);
          return {
            ...p,
            filter,
            previewUrl: upd.previewUrl,
            previewBlob: upd.previewBlob,
            width: upd.width,
            height: upd.height,
          };
        })
      );
      if (applyAll) {
        onNotify(`Applied ${FILTER_OPTIONS.find((f) => f.id === filter)?.label} to all pages.`, 'success');
      }
    } catch {
      onNotify('Filter processing failed.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteCurrentPage = () => {
    if (!currentPage) return;
    URL.revokeObjectURL(currentPage.rawUrl);
    if (currentPage.croppedUrl !== currentPage.rawUrl) URL.revokeObjectURL(currentPage.croppedUrl);
    if (currentPage.previewUrl !== currentPage.croppedUrl && currentPage.previewUrl !== currentPage.rawUrl) {
      URL.revokeObjectURL(currentPage.previewUrl);
    }

    setPages((prev) => {
      const next = prev.filter((_, i) => i !== activeIdx);
      if (next.length === 0) {
        setActiveIdx(0);
        setStep('capture');
      } else {
        setActiveIdx(Math.min(activeIdx, next.length - 1));
      }
      return next;
    });
  };

  const handleCommitSave = async (title: string, folderId: string) => {
    if (pages.length === 0) return;
    setSaving(true);
    try {
      const scannedPages: ScannedPage[] = pages.map((p) => ({
        id: createId('pg'),
        originalUrl: p.croppedUrl,
        previewUrl: p.previewUrl,
        width: p.width,
        height: p.height,
        filter: p.filter,
        filterCache: {
          original: p.croppedUrl,
          [p.filter]: p.previewUrl,
        },
        originalBlob: p.croppedBlob,
      }));

      pages.forEach((p) => {
        if (p.rawUrl !== p.croppedUrl) URL.revokeObjectURL(p.rawUrl);
      });

      const pdfBlob = await generatePdfFromImages(pages.map((p) => p.previewBlob));
      const pdfUrl = URL.createObjectURL(pdfBlob);
      const now = Date.now();

      const doc: DocumentItem = {
        id: createId('doc'),
        title,
        folderId,
        createdAt: now,
        updatedAt: now,
        pages: scannedPages,
        pdfUrl,
        pdfBlob,
        thumbnailUrl: scannedPages[0].previewUrl,
        ocrText: '',
        activeFilter: pages[0].filter,
        sourceType: 'scan',
      };

      committedRef.current = true;
      onSaveDocument(doc);
      onNotify(`Saved "${title}" to Library.`, 'success');
      onClose();
    } catch {
      onNotify('Failed to generate PDF document.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0A0D18] flex flex-col text-white animate-fade-in">
      {/* Hidden multi-file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleUploadFiles}
        className="hidden"
      />

      {/* Top Bar */}
      <div className="h-14 px-3.5 md:px-5 flex items-center justify-between bg-[#14192D] border-b border-[#232B42] shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#232B42] hover:bg-[#2C3652] text-slate-200 transition-colors"
            aria-label="Close scanner"
          >
            <X className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-sm font-bold leading-tight">
              {step === 'capture' ? 'Smart Scanner' : step === 'crop' ? 'Adjust Corners' : 'Enhance & Review'}
            </h2>
            <p className="text-[11px] text-[#8E98B3]">
              {pages.length > 0
                ? `${pages.length} ${pages.length === 1 ? 'page' : 'pages'} ready`
                : step === 'capture'
                ? autoScan
                  ? 'Auto-scan detects document edges'
                  : 'Manual capture mode'
                : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {step === 'capture' && pages.length > 0 && (
            <button
              type="button"
              onClick={() => setStep('review')}
              className="px-3.5 py-1.5 rounded-xl bg-[#3D399C] hover:bg-[#4B48B5] text-xs font-semibold transition-colors"
            >
              Review ({pages.length})
            </button>
          )}

          {step === 'review' && (
            <button
              type="button"
              disabled={processing || pages.length === 0}
              onClick={() => setShowSaveModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#98A2FF] hover:bg-[#AAB2FF] disabled:opacity-50 text-[#0F1322] text-xs font-bold transition-colors"
            >
              <Check className="w-4 h-4" />
              Save PDF
            </button>
          )}
        </div>
      </div>

      {/* Main Workspace */}
      <div className="flex-1 min-h-0 relative flex items-center justify-center overflow-hidden bg-[#0A0D18] p-2.5 md:p-5">
        {flashEffect && (
          <div className="pointer-events-none absolute inset-0 z-40 bg-white/80 animate-fade-in" />
        )}

        {processing && (
          <div className="absolute inset-0 z-30 bg-[#0A0D18]/75 backdrop-blur-sm flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-8 h-8 text-[#98A2FF] animate-spin" />
            <span className="text-xs font-semibold text-slate-200">
              {captureFilter === 'magic' || captureFilter === 'super'
                ? 'Applying AI enhancement...'
                : 'Processing page...'}
            </span>
          </div>
        )}

        {step === 'capture' && (
          <div className="relative w-full h-full max-w-4xl flex flex-col items-center justify-center">
            {cameraError ? (
              <div className="max-w-sm text-center p-6 rounded-2xl bg-[#1C2337] border border-[#2A334A]">
                <Camera className="w-10 h-10 text-[#8E98B3] mx-auto mb-3" />
                <p className="text-sm font-semibold text-white mb-1">Camera unavailable</p>
                <p className="text-xs text-[#8E98B3] mb-5 leading-relaxed">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#98A2FF] hover:bg-[#AAB2FF] text-[#0F1322] text-sm font-bold"
                >
                  <Upload className="w-4 h-4" />
                  Upload Images
                </button>
              </div>
            ) : (
              <div className="relative w-full h-full flex items-center justify-center rounded-2xl overflow-hidden bg-black border border-[#232B42]">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-contain"
                />
                {/* Real-time edge detection overlay canvas */}
                <canvas
                  ref={overlayCanvasRef}
                  className="pointer-events-none absolute inset-0 w-full h-full"
                />

                {/* Static corner guides when no quad is locked yet */}
                {cameraReady && (!autoScan || !detectedQuad) && (
                  <div className="pointer-events-none absolute inset-6 md:inset-10 rounded-xl border border-white/15">
                    <div className="absolute top-0 left-0 w-7 h-7 border-t-2 border-l-2 border-[#98A2FF]/80 rounded-tl-lg" />
                    <div className="absolute top-0 right-0 w-7 h-7 border-t-2 border-r-2 border-[#98A2FF]/80 rounded-tr-lg" />
                    <div className="absolute bottom-0 left-0 w-7 h-7 border-b-2 border-l-2 border-[#98A2FF]/80 rounded-bl-lg" />
                    <div className="absolute bottom-0 right-0 w-7 h-7 border-b-2 border-r-2 border-[#98A2FF]/80 rounded-br-lg" />
                  </div>
                )}

                {/* Live Auto-Scan Status Pill */}
                {cameraReady && autoScan && (
                  <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#0F1322]/85 border border-white/15 backdrop-blur-sm">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          stabilityPct >= 65
                            ? 'bg-[#22C3E6] animate-pulse'
                            : detectedQuad
                            ? 'bg-[#98A2FF]'
                            : 'bg-slate-400'
                        }`}
                      />
                      {stabilityPct >= 15
                        ? `Hold steady... ${stabilityPct}%`
                        : detectedQuad
                        ? 'Document locked'
                        : 'Position document in frame'}
                    </span>
                    {stabilityPct > 0 && (
                      <div className="w-36 h-1 rounded-full bg-white/20 overflow-hidden">
                        <div
                          className="h-full bg-[#22C3E6] transition-all duration-150"
                          style={{ width: `${stabilityPct}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}

                {!cameraReady && (
                  <div className="absolute inset-0 flex items-center justify-center text-slate-300 text-sm">
                    <Loader2 className="w-6 h-6 animate-spin mr-2" /> Starting camera...
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {step === 'crop' && currentPage && (
          <div className="w-full h-full flex flex-col items-center justify-center">
            <CropCanvas imageUrl={currentPage.rawUrl} quad={workingQuad} onChange={setWorkingQuad} />
          </div>
        )}

        {step === 'review' && currentPage && (
          <div className="relative w-full h-full flex items-center justify-center">
            <img
              src={comparingOriginal ? currentPage.croppedUrl : currentPage.previewUrl}
              alt={`Page ${activeIdx + 1}`}
              className="max-h-full max-w-full rounded-lg shadow-2xl object-contain bg-white"
            />
            {comparingOriginal && (
              <span className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-[#0F1322]/90 border border-white/20 text-[11px] font-bold">
                Original (Before)
              </span>
            )}
            {pages.length > 1 && (
              <>
                <button
                  type="button"
                  disabled={activeIdx === 0}
                  onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                  className="absolute left-2 md:left-4 w-10 h-10 rounded-full bg-[#1C2337]/90 hover:bg-[#273049] disabled:opacity-30 flex items-center justify-center border border-[#2A334A]"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  disabled={activeIdx === pages.length - 1}
                  onClick={() => setActiveIdx((i) => Math.min(pages.length - 1, i + 1))}
                  className="absolute right-2 md:right-4 w-10 h-10 rounded-full bg-[#1C2337]/90 hover:bg-[#273049] disabled:opacity-30 flex items-center justify-center border border-[#2A334A]"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="bg-[#14192D] border-t border-[#232B42] px-3.5 md:px-5 py-3 pb-safe shrink-0">
        {step === 'capture' && (
          <div className="max-w-xl mx-auto space-y-3">
            {/* Capture Mode & Preset Row: Auto vs Manual + AI Enhance vs Original */}
            <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
              <div className="inline-flex items-center p-1 rounded-full bg-[#1C2337] border border-[#2A334A]">
                <button
                  type="button"
                  onClick={() => setAutoScan(true)}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                    autoScan ? 'bg-[#98A2FF] text-[#0F1322]' : 'text-[#8E98B3] hover:text-white'
                  }`}
                >
                  <ScanSearch className="w-3 h-3" /> Auto Scan
                </button>
                <button
                  type="button"
                  onClick={() => setAutoScan(false)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                    !autoScan ? 'bg-[#3D399C] text-white' : 'text-[#8E98B3] hover:text-white'
                  }`}
                >
                  Manual
                </button>
              </div>

              <div className="inline-flex items-center gap-1">
                {(
                  [
                    { id: 'magic', label: 'Magic AI' },
                    { id: 'super', label: 'Super' },
                    { id: 'bw', label: 'B&W' },
                    { id: 'original', label: 'Original' },
                  ] as { id: FilterType; label: string }[]
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setCaptureFilter(preset.id)}
                    className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      captureFilter === preset.id
                        ? 'bg-[#3D399C] border-[#5D5AD6] text-white'
                        : 'bg-[#1C2337] border-[#2A334A] text-[#98A2B8] hover:text-white'
                    }`}
                  >
                    {preset.id === 'magic' && <Wand2 className="w-2.5 h-2.5" />}
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Shutter Row */}
            <div className="flex items-center justify-between gap-4 px-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl hover:bg-[#1C2337] text-[#C5CBE0] transition-colors"
              >
                <Upload className="w-5 h-5" />
                <span className="text-[11px] font-medium">Upload</span>
              </button>

              <button
                type="button"
                disabled={!cameraReady || processing}
                onClick={handleManualCapture}
                className="w-16 h-16 rounded-full bg-white p-1 shadow-xl disabled:opacity-40 active:scale-95 transition-transform"
                aria-label="Capture photo"
              >
                <span className="w-full h-full rounded-full bg-[#98A2FF] flex items-center justify-center border-2 border-[#0F1322]">
                  <Camera className="w-6 h-6 text-[#0F1322]" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl hover:bg-[#1C2337] text-[#C5CBE0] transition-colors"
              >
                <SwitchCamera className="w-5 h-5" />
                <span className="text-[11px] font-medium">Flip</span>
              </button>
            </div>
          </div>
        )}

        {step === 'crop' && (
          <div className="max-w-xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleAutoDetectInCrop}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#272D53] hover:bg-[#323A6B] text-xs font-semibold text-[#98A2FF]"
              >
                <ScanSearch className="w-3.5 h-3.5" /> Auto Detect
              </button>
              <button
                type="button"
                onClick={() => setWorkingQuad(defaultQuad())}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1C2337] hover:bg-[#252E47] text-xs font-semibold text-slate-200"
              >
                <Crop className="w-3.5 h-3.5" /> Reset
              </button>
              <button
                type="button"
                onClick={() =>
                  setWorkingQuad([
                    { x: 0, y: 0 },
                    { x: 1, y: 0 },
                    { x: 1, y: 1 },
                    { x: 0, y: 1 },
                  ])
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1C2337] hover:bg-[#252E47] text-xs font-semibold text-slate-200"
              >
                <Maximize2 className="w-3.5 h-3.5" /> Full
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep('review')}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-[#1C2337]"
              >
                Skip
              </button>
              <button
                type="button"
                onClick={handleApplyCrop}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#98A2FF] hover:bg-[#AAB2FF] text-xs font-bold text-[#0F1322]"
              >
                <Check className="w-4 h-4" /> Apply Crop
              </button>
            </div>
          </div>
        )}

        {step === 'review' && currentPage && (
          <div className="max-w-3xl mx-auto space-y-3">
            {/* Filter Switcher Row (all 6 pro filters) */}
            <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1.5">
                {FILTER_OPTIONS.map((f) => {
                  const active = currentPage.filter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handleChangeFilter(f.id, false)}
                      className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                        active
                          ? 'bg-[#98A2FF] text-[#0F1322] font-bold shadow-sm'
                          : 'bg-[#1C2337] text-[#C5CBE0] hover:bg-[#252E47]'
                      }`}
                    >
                      {(f.id === 'magic' || f.id === 'super') && <Sparkles className="w-3 h-3" />}
                      {f.shortLabel}
                    </button>
                  );
                })}
              </div>
              {pages.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleChangeFilter(currentPage.filter, true)}
                  className="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold border border-[#22C3E6]/50 text-[#22C3E6] hover:bg-[#22C3E6]/10"
                >
                  Apply to All
                </button>
              )}
            </div>

            {/* Action & Thumbnail Strip */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {pages.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`relative shrink-0 w-11 h-14 rounded-lg overflow-hidden border-2 transition-all ${
                      idx === activeIdx ? 'border-[#98A2FF] scale-105' : 'border-[#2A334A] opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={p.previewUrl} alt={`Thumb ${idx + 1}`} className="w-full h-full object-cover bg-white" />
                    <span className="absolute bottom-0.5 right-0.5 px-1 rounded text-[9px] font-bold bg-[#0F1322]/85 text-white">
                      {idx + 1}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setStep('capture')}
                  className="shrink-0 w-11 h-14 rounded-lg border-2 border-dashed border-[#2A334A] hover:border-[#98A2FF] flex flex-col items-center justify-center text-[#8E98B3] hover:text-[#98A2FF] transition-colors"
                  title="Add another page"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onPointerDown={() => setComparingOriginal(true)}
                  onPointerUp={() => setComparingOriginal(false)}
                  onPointerLeave={() => setComparingOriginal(false)}
                  onPointerCancel={() => setComparingOriginal(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#1C2337] hover:bg-[#252E47] text-xs font-semibold text-slate-200 select-none"
                  title="Hold to compare with original"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Compare</span>
                </button>
                <button
                  type="button"
                  onClick={handleRotatePage}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#1C2337] hover:bg-[#252E47] text-xs font-semibold text-slate-200"
                  title="Rotate 90°"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleOpenCrop}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#1C2337] hover:bg-[#252E47] text-xs font-semibold text-slate-200"
                  title="Crop & adjust corners"
                >
                  <Crop className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleDeleteCurrentPage}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-xs font-semibold text-rose-400"
                  title="Delete page"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {showSaveModal && (
        <SaveDocumentModal
          defaultTitle={defaultDocTitle('Scan')}
          defaultFolderId={defaultFolderId}
          pageCount={pages.length}
          thumbnailUrl={pages[0]?.previewUrl}
          folders={folders}
          saving={saving}
          onCancel={() => setShowSaveModal(false)}
          onSave={handleCommitSave}
        />
      )}
    </div>
  );
};
