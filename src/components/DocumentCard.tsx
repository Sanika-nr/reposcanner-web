import React, { useEffect, useRef, useState } from 'react';
import {
  MoreVertical,
  FileText,
  Pencil,
  FolderInput,
  ScanText,
  Download,
  Trash2,
  Sparkles,
} from 'lucide-react';
import { DocumentItem, Folder, ViewMode } from '../types';
import { formatTimestamp } from '../utils/format';

interface DocumentCardProps {
  doc: DocumentItem;
  folder?: Folder;
  viewMode: ViewMode;
  matchedInOcr: boolean;
  onOpen: (doc: DocumentItem) => void;
  onRename: (doc: DocumentItem) => void;
  onMove: (doc: DocumentItem) => void;
  onRunOcr: (doc: DocumentItem) => void;
  onDownloadPdf: (doc: DocumentItem) => void;
  onDelete: (doc: DocumentItem) => void;
}

export const DocumentCard: React.FC<DocumentCardProps> = ({
  doc,
  folder,
  viewMode,
  matchedInOcr,
  onOpen,
  onRename,
  onMove,
  onRunOcr,
  onDownloadPdf,
  onDelete,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [menuOpen]);

  const pageLabel = `${doc.pages.length} pg`;

  const menuItems = [
    { label: 'Rename', icon: Pencil, action: () => onRename(doc), danger: false },
    { label: 'Move to Folder', icon: FolderInput, action: () => onMove(doc), danger: false },
    { label: 'Run OCR', icon: ScanText, action: () => onRunOcr(doc), danger: false },
    { label: 'Download PDF', icon: Download, action: () => onDownloadPdf(doc), danger: false },
    { label: 'Delete', icon: Trash2, action: () => onDelete(doc), danger: true },
  ];

  const menuPopup = menuOpen && (
    <div
      className="absolute right-0 top-full mt-1 z-30 w-44 rounded-xl bg-white dark:bg-[#1C2337] border border-slate-200 dark:border-[#2A334A] shadow-2xl py-1 animate-scale-in"
      onClick={(e) => e.stopPropagation()}
    >
      {menuItems.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              setMenuOpen(false);
              item.action();
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium transition-colors text-left ${
              item.danger
                ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                : 'text-slate-700 dark:text-[#E2E6F5] hover:bg-slate-50 dark:hover:bg-[#252E47]'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );

  if (viewMode === 'list') {
    return (
      <div
        onClick={() => onOpen(doc)}
        className="group flex items-center gap-3.5 p-3 rounded-2xl bg-white dark:bg-[#1C2337] border border-slate-200 dark:border-[#273047] hover:border-brand-400 dark:hover:border-[#5D5AD6] hover:shadow-soft transition-all cursor-pointer"
      >
        <div className="w-12 h-16 rounded-lg overflow-hidden bg-slate-100 dark:bg-[#333C4F] border border-slate-200/80 dark:border-[#2F3952] shrink-0 flex items-center justify-center">
          {doc.thumbnailUrl ? (
            <img src={doc.thumbnailUrl} alt={doc.title} className="w-full h-full object-cover" />
          ) : (
            <FileText className="w-5 h-5 text-slate-400 dark:text-[#8A94AE]" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate group-hover:text-brand-600 dark:group-hover:text-[#98A2FF] transition-colors">
              {doc.title}
            </h3>
            {matchedInOcr && (
              <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#22C3E6]/15 text-[#0284C7] dark:text-[#22C3E6] border border-[#22C3E6]/30">
                <Sparkles className="w-2.5 h-2.5" />
                Matched in text
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center flex-wrap gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-[#8A94AE]">
            <span>{formatTimestamp(doc.createdAt)}</span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-[#2A334A] text-slate-600 dark:text-[#D9DEEE]">
              {pageLabel}
            </span>
            {folder && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: folder.color }} />
                {folder.name}
              </span>
            )}
          </div>
        </div>

        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 dark:text-[#98A2B8] hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#28314A] transition-colors"
            aria-label="Document actions"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
          {menuPopup}
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={() => onOpen(doc)}
      className="group flex flex-col rounded-2xl bg-white dark:bg-[#1C2337] border border-slate-200 dark:border-[#273047] hover:border-brand-400 dark:hover:border-[#5D5AD6] hover:shadow-soft transition-all cursor-pointer overflow-visible"
    >
      {/* Thumbnail area */}
      <div className="relative aspect-[3/3.6] w-full overflow-hidden rounded-t-2xl bg-slate-100 dark:bg-[#333C4F]">
        {doc.thumbnailUrl ? (
          <img
            src={doc.thumbnailUrl}
            alt={doc.title}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <FileText className="w-10 h-10 text-slate-300 dark:text-[#8E98B3]" />
          </div>
        )}

        {/* Page count pill — bottom right matching RepoScanner Android */}
        <span className="absolute bottom-2 right-2 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#1E2436]/90 text-white backdrop-blur-sm shadow-sm">
          {pageLabel}
        </span>

        {/* Matched in text badge */}
        {matchedInOcr && (
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#22C3E6] text-[#0F1322] shadow-sm">
            <Sparkles className="w-2.5 h-2.5" />
            Matched in text
          </span>
        )}
      </div>

      {/* Footer metadata */}
      <div className="px-3 py-2.5 flex items-start justify-between gap-1.5">
        <div className="min-w-0 flex-1">
          <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate group-hover:text-brand-600 dark:group-hover:text-[#98A2FF] transition-colors">
            {doc.title}
          </h3>
          <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500 dark:text-[#8A94AE]">
            <span className="truncate">{formatTimestamp(doc.createdAt)}</span>
            {folder && (
              <span className="inline-flex items-center gap-1 shrink-0 font-medium">
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: folder.color }} />
                {folder.name}
              </span>
            )}
          </div>
        </div>

        <div ref={menuRef} className="relative shrink-0 -mr-1.5 -mt-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 dark:text-[#98A2B8] hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#28314A] transition-colors"
            aria-label="Document actions"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
          {menuPopup}
        </div>
      </div>
    </div>
  );
};
