import React, { useState } from 'react';
import { X, Stamp, FileText, Loader2, Save, Download } from 'lucide-react';
import { DocumentItem, Folder } from '../../types';
import { applyWatermarkToPdf, renderPdfToPages } from '../../utils/pdfUtils';
import { createId, sanitizeFilename, triggerDownloadBlob } from '../../utils/format';

interface WatermarkPdfModalProps {
  documents: DocumentItem[];
  folders: Folder[];
  onClose: () => void;
  onSaveDocument: (doc: DocumentItem) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const COLOR_OPTIONS = [
  { hex: '#DC2626', label: 'Red' },
  { hex: '#4F46E5', label: 'Indigo' },
  { hex: '#334155', label: 'Slate' },
  { hex: '#0284C7', label: 'Blue' },
  { hex: '#059669', label: 'Green' },
];

export const WatermarkPdfModal: React.FC<WatermarkPdfModalProps> = ({
  documents,
  folders,
  onClose,
  onSaveDocument,
  onNotify,
}) => {
  const [selectedDocId, setSelectedDocId] = useState(documents[0]?.id ?? '');
  const [text, setText] = useState('CONFIDENTIAL');
  const [opacity, setOpacity] = useState(0.28);
  const [color, setColor] = useState('#DC2626');
  const [angle, setAngle] = useState(-40);
  const [tiled, setTiled] = useState(false);
  const [processing, setProcessing] = useState(false);

  const selectedDoc = documents.find((d) => d.id === selectedDocId);

  const handleApply = async (mode: 'library' | 'download') => {
    if (!selectedDoc || !text.trim() || processing) return;
    setProcessing(true);
    try {
      const watermarkedBlob = await applyWatermarkToPdf(selectedDoc.pdfBlob, {
        text: text.trim(),
        opacity,
        color,
        angle,
        tiled,
      });

      const outTitle = `${selectedDoc.title} (Watermarked)`;
      if (mode === 'download') {
        triggerDownloadBlob(watermarkedBlob, `${sanitizeFilename(outTitle)}.pdf`);
        onNotify(`Downloaded ${sanitizeFilename(outTitle)}.pdf`, 'success');
        onClose();
        return;
      }

      const pages = await renderPdfToPages(watermarkedBlob, { scale: 1.4, quality: 0.9 });
      const pdfUrl = URL.createObjectURL(watermarkedBlob);
      const now = Date.now();
      const targetFolder = selectedDoc.folderId || folders[0]?.id || 'notes';

      const newDoc: DocumentItem = {
        id: createId('doc'),
        title: outTitle,
        folderId: targetFolder,
        createdAt: now,
        updatedAt: now,
        pages,
        pdfUrl,
        pdfBlob: watermarkedBlob,
        thumbnailUrl: pages[0]?.previewUrl ?? '',
        ocrText: selectedDoc.ocrText,
        activeFilter: 'original',
        sourceType: 'watermark',
      };
      onSaveDocument(newDoc);
      onNotify(`Saved "${outTitle}" to Library.`, 'success');
      onClose();
    } catch {
      onNotify('Failed to apply watermark.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#1C2337] border border-[#E2E8F0] dark:border-[#2A334A] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-scale-in">
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#2A334A] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-500/15 flex items-center justify-center text-teal-600 dark:text-teal-400">
              <Stamp className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">PDF Watermark</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Stamp diagonal text across every page</p>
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

        <div className="p-5 overflow-y-auto flex-1">
          {documents.length === 0 ? (
            <div className="py-12 text-center">
              <FileText className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No documents in Library yet</p>
              <p className="text-xs text-slate-400 mt-1">
                Scan or import a PDF first, then come back to add a watermark.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Controls */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Select Document
                  </label>
                  <select
                    value={selectedDocId}
                    onChange={(e) => setSelectedDocId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#14192D] border border-[#E2E8F0] dark:border-[#2A334A] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                  >
                    {documents.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.title} ({doc.pages.length}p)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Watermark Text
                  </label>
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    maxLength={40}
                    placeholder="CONFIDENTIAL"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#14192D] border border-[#E2E8F0] dark:border-[#2A334A] text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Color
                  </label>
                  <div className="flex items-center gap-2.5">
                    {COLOR_OPTIONS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => setColor(c.hex)}
                        title={c.label}
                        className={`w-7 h-7 rounded-full transition-transform ${
                          color === c.hex ? 'scale-110 ring-2 ring-offset-2 ring-brand-500 dark:ring-offset-slate-800' : ''
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    <span>Opacity</span>
                    <span>{Math.round(opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={0.75}
                    step={0.05}
                    value={opacity}
                    onChange={(e) => setOpacity(parseFloat(e.target.value))}
                    className="w-full accent-brand-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    <span>Angle</span>
                    <span>{angle}°</span>
                  </div>
                  <input
                    type="range"
                    min={-75}
                    max={75}
                    step={5}
                    value={angle}
                    onChange={(e) => setAngle(parseInt(e.target.value, 10))}
                    className="w-full accent-brand-600"
                  />
                </div>

                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tiled}
                    onChange={(e) => setTiled(e.target.checked)}
                    className="w-4 h-4 rounded accent-brand-600"
                  />
                  Repeat watermark across page (tiled)
                </label>
              </div>

              {/* Live Visual Preview */}
              <div className="flex flex-col items-center justify-center">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Live Preview (Page 1)
                </p>
                <div className="relative w-full max-w-[230px] aspect-[3/4] rounded-xl overflow-hidden bg-white border border-[#E2E8F0] dark:border-[#2A334A] shadow-md flex items-center justify-center">
                  {selectedDoc?.thumbnailUrl && (
                    <img
                      src={selectedDoc.thumbnailUrl}
                      alt="Preview"
                      className="w-full h-full object-cover opacity-90"
                    />
                  )}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
                    {tiled ? (
                      <div className="grid grid-cols-2 gap-x-6 gap-y-8 -rotate-12 scale-125">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <span
                            key={i}
                            className="font-extrabold text-xs tracking-wider whitespace-nowrap"
                            style={{
                              color,
                              opacity,
                              transform: `rotate(${-angle}deg)`,
                            }}
                          >
                            {text || 'WATERMARK'}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span
                        className="font-extrabold text-xl tracking-wider whitespace-nowrap"
                        style={{
                          color,
                          opacity,
                          transform: `rotate(${-angle}deg)`,
                        }}
                      >
                        {text || 'WATERMARK'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {documents.length > 0 && (
          <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#14192D]/80 border-t border-[#E2E8F0] dark:border-[#2A334A] flex flex-wrap items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              disabled={!selectedDoc || !text.trim() || processing}
              onClick={() => handleApply('download')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#232B42] border border-[#E2E8F0] dark:border-[#2A334A] hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Download Copy
            </button>
            <button
              type="button"
              disabled={!selectedDoc || !text.trim() || processing}
              onClick={() => handleApply('library')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white"
            >
              {processing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              {processing ? 'Stamping...' : 'Save New Copy'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
