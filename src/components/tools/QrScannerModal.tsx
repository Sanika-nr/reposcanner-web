import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { X, QrCode, Camera, Upload, Copy, Check, ExternalLink, RotateCcw } from 'lucide-react';
import { isValidUrl } from '../../utils/format';

interface QrScannerModalProps {
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({ onClose, onNotify }) => {
  const [source, setSource] = useState<'camera' | 'upload'>('camera');
  const [result, setResult] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const qrRef = useRef<Html5Qrcode | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const readerId = 'reposcanner-qr-reader';

  const stopScanner = async () => {
    const instance = qrRef.current;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // ignore cleanup errors
    }
    qrRef.current = null;
    setScanning(false);
  };

  useEffect(() => {
    if (source !== 'camera' || result) {
      stopScanner();
      return;
    }

    let cancelled = false;
    const start = async () => {
      setError(null);
      try {
        const html5Qr = new Html5Qrcode(readerId);
        qrRef.current = html5Qr;
        setScanning(true);
        await html5Qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            if (!cancelled) {
              setResult(decodedText);
              stopScanner();
            }
          },
          () => {}
        );
      } catch {
        if (!cancelled) {
          setScanning(false);
          setError('Camera unavailable or permission denied. Try uploading a QR/barcode image instead.');
        }
      }
    };

    const timer = setTimeout(start, 80);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopScanner();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, result]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    await stopScanner();
    try {
      const html5Qr = new Html5Qrcode(readerId);
      const decoded = await html5Qr.scanFile(file, false);
      html5Qr.clear();
      setResult(decoded);
    } catch {
      setError('No QR code or barcode could be detected in that image.');
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result);
      setCopied(true);
      onNotify('Copied decoded text.', 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Failed to copy text.', 'error');
    }
  };

  const decodedIsUrl = result ? isValidUrl(result) : false;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <input ref={fileRef} type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#1C2337] border border-[#E2E8F0] dark:border-[#2A334A] shadow-2xl overflow-hidden animate-scale-in">
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#2A334A] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <QrCode className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">QR &amp; Barcode Scanner</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Scan via webcam or uploaded image</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopScanner();
              onClose();
            }}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!result && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-[#232B42]">
              <button
                type="button"
                onClick={() => setSource('camera')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                  source === 'camera'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Camera className="w-3.5 h-3.5" /> Webcam
              </button>
              <button
                type="button"
                onClick={() => setSource('upload')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                  source === 'upload'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Upload className="w-3.5 h-3.5" /> Upload Image
              </button>
            </div>
          )}

          {/* Dedicated container required by html5-qrcode */}
          <div
            id={readerId}
            className={`w-full overflow-hidden rounded-xl bg-slate-950 ${
              result || source !== 'camera' ? 'hidden' : 'min-h-[260px]'
            }`}
          />

          {source === 'upload' && !result && (
            <div className="py-10 rounded-2xl border-2 border-dashed border-slate-300 dark:border-[#2A334A] text-center">
              <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Pick an image with a QR code or barcode
              </p>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
              >
                <Upload className="w-4 h-4" /> Choose Image
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300">
              {error}
            </div>
          )}

          {scanning && !error && !result && source === 'camera' && (
            <p className="text-xs text-center text-slate-500 dark:text-slate-400">
              Point your camera at a QR code or barcode...
            </p>
          )}

          {result && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1.5">
                  Decoded Result
                </p>
                <p className="text-sm font-mono text-slate-900 dark:text-slate-100 break-all select-all">
                  {result}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#232B42] hover:bg-slate-200"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Scan Another
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  {decodedIsUrl && (
                    <a
                      href={result.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-cyanaccent-500 hover:bg-cyanaccent-600 text-white"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Link
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
