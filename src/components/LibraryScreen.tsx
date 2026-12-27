import React, { useMemo } from 'react';
import {
  Search,
  Plus,
  FileUp,
  CreditCard,
  FolderOpen,
  X,
} from 'lucide-react';
import { DocumentItem, Folder, SortOption, ViewMode } from '../types';
import { DocumentCard } from './DocumentCard';
import { ScanDocIcon } from './BrandLogo';

interface LibraryScreenProps {
  documents: DocumentItem[];
  folders: Folder[];
  selectedFolderId: string;
  onSelectFolder: (folderId: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  onNewFolder: () => void;
  onNewScan: () => void;
  onQuickImport: () => void;
  onQuickIdCard: () => void;
  onOpenDoc: (doc: DocumentItem) => void;
  onRenameDoc: (doc: DocumentItem) => void;
  onMoveDoc: (doc: DocumentItem) => void;
  onRunOcr: (doc: DocumentItem) => void;
  onDownloadPdf: (doc: DocumentItem) => void;
  onDeleteDoc: (doc: DocumentItem) => void;
}

export const LibraryScreen: React.FC<LibraryScreenProps> = ({
  documents,
  folders,
  selectedFolderId,
  onSelectFolder,
  searchQuery,
  onSearchChange,
  sortBy,
  viewMode,
  onNewFolder,
  onNewScan,
  onQuickImport,
  onQuickIdCard,
  onOpenDoc,
  onRenameDoc,
  onMoveDoc,
  onRunOcr,
  onDownloadPdf,
  onDeleteDoc,
}) => {
  const folderMap = useMemo(() => {
    const m = new Map<string, Folder>();
    folders.forEach((f) => m.set(f.id, f));
    return m;
  }, [folders]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = documents
      .filter((doc) => {
        if (selectedFolderId !== 'all' && doc.folderId !== selectedFolderId) {
          return false;
        }
        if (!q) return true;
        const inTitle = doc.title.toLowerCase().includes(q);
        const inOcr = doc.ocrText.toLowerCase().includes(q);
        return inTitle || inOcr;
      })
      .map((doc) => {
        const qClean = searchQuery.trim().toLowerCase();
        const inTitle = qClean ? doc.title.toLowerCase().includes(qClean) : false;
        const inOcr = qClean ? doc.ocrText.toLowerCase().includes(qClean) : false;
        return { doc, matchedInOcr: Boolean(qClean && !inTitle && inOcr) };
      });

    list.sort((a, b) => {
      switch (sortBy) {
        case 'oldest':
          return a.doc.createdAt - b.doc.createdAt;
        case 'name':
          return a.doc.title.localeCompare(b.doc.title);
        case 'pages':
          return b.doc.pages.length - a.doc.pages.length || b.doc.createdAt - a.doc.createdAt;
        case 'newest':
        default:
          return b.doc.createdAt - a.doc.createdAt;
      }
    });

    return list;
  }, [documents, selectedFolderId, searchQuery, sortBy]);

  return (
    <div className="px-4 md:px-7 py-4 md:py-6 max-w-6xl mx-auto">
      {/* Pill Search Bar — matches RepoScanner Android screenshot */}
      <div className="relative mb-4">
        <Search className="w-[18px] h-[18px] text-slate-400 dark:text-[#7E88A3] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search titles or text inside scans..."
          className="w-full pl-11 pr-10 py-3 rounded-full bg-white dark:bg-[#1C2337] border border-slate-200 dark:border-[#2F3952] text-[14px] text-slate-900 dark:text-[#EEF0FA] placeholder:text-slate-400 dark:placeholder:text-[#7E88A3] focus:outline-none focus:ring-2 focus:ring-[#98A2FF]/35 focus:border-[#5D5AD6] dark:focus:border-[#98A2FF]/70 transition-all"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Folder Chips — rounded-xl with All (count), IDs, Notes, Receipts, + New Folder */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 mb-4">
        <button
          type="button"
          onClick={() => onSelectFolder('all')}
          className={`shrink-0 px-4 py-1.5 rounded-[10px] text-[13px] font-semibold border transition-all ${
            selectedFolderId === 'all'
              ? 'bg-[#3D399C] border-[#3D399C] text-white'
              : 'bg-white dark:bg-[#1C2337] border-slate-200 dark:border-[#2A334A] text-slate-700 dark:text-[#E2E6F5] hover:border-[#5D5AD6]'
          }`}
        >
          All ({documents.length})
        </button>

        {folders.map((folder) => {
          const active = selectedFolderId === folder.id;
          return (
            <button
              key={folder.id}
              type="button"
              onClick={() => onSelectFolder(folder.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-[13px] font-semibold border transition-all ${
                active
                  ? 'bg-[#3D399C] border-[#3D399C] text-white'
                  : 'bg-white dark:bg-[#1C2337] border-slate-200 dark:border-[#2A334A] text-slate-700 dark:text-[#E2E6F5] hover:border-[#5D5AD6]'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: active ? '#FFFFFF' : folder.color }}
              />
              {folder.name}
            </button>
          );
        })}

        <button
          type="button"
          onClick={onNewFolder}
          className="shrink-0 inline-flex items-center gap-1 px-3.5 py-1.5 rounded-[10px] text-[13px] font-semibold border border-slate-200 dark:border-[#2A334A] bg-white dark:bg-[#1C2337] text-[#3D399C] dark:text-[#98A2FF] hover:bg-brand-50 dark:hover:bg-[#242C45] transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          New Folder
        </button>
      </div>

      {/* Document Grid / List / Empty State */}
      {documents.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#1C2337] border border-slate-200 dark:border-[#273047] p-8 md:p-12 text-center shadow-sm mt-2">
          <div className="w-16 h-16 mx-auto rounded-full bg-[#EEF0FF] dark:bg-[#2C2F57] flex items-center justify-center mb-4">
            <FolderOpen className="w-8 h-8 text-[#3D399C] dark:text-[#98A2FF]" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">No scans in this session yet</h2>
          <p className="text-sm text-slate-500 dark:text-[#8E98B3] max-w-md mx-auto mt-1.5 mb-6 leading-relaxed">
            Scan documents with your camera, upload photos or PDFs, enhance them cleanly, and download straight to your device.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onNewScan}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[16px] bg-[#98A2FF] hover:bg-[#AAB2FF] text-[#0F1322] text-sm font-bold shadow-sm transition-colors"
            >
              <ScanDocIcon className="w-[18px] h-[18px]" />
              New Scan
            </button>
            <button
              type="button"
              onClick={onQuickImport}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[16px] bg-slate-100 dark:bg-[#252E47] hover:bg-slate-200 dark:hover:bg-[#2E3856] text-slate-700 dark:text-[#E2E6F5] text-sm font-semibold transition-colors"
            >
              <FileUp className="w-4 h-4" />
              Import Files
            </button>
            <button
              type="button"
              onClick={onQuickIdCard}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[16px] bg-[#193A49]/10 dark:bg-[#193A49] hover:bg-[#193A49]/20 dark:hover:bg-[#1E4759] text-[#0284C7] dark:text-[#22C3E6] text-sm font-semibold transition-colors"
            >
              <CreditCard className="w-4 h-4" />
              ID Card
            </button>
          </div>
        </div>
      ) : filteredDocs.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#1C2337] border border-slate-200 dark:border-[#273047] p-10 text-center">
          <p className="text-sm font-semibold text-slate-700 dark:text-white">No matching documents found</p>
          <p className="text-xs text-slate-500 dark:text-[#8E98B3] mt-1">
            Try switching folders or clearing your search query.
          </p>
          {(searchQuery || selectedFolderId !== 'all') && (
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onSelectFolder('all');
              }}
              className="mt-4 px-4 py-2 rounded-xl text-xs font-semibold bg-[#3D399C] text-white hover:bg-[#4A46B0] transition-colors"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4">
          {filteredDocs.map(({ doc, matchedInOcr }) => (
            <DocumentCard
              key={doc.id}
              doc={doc}
              folder={folderMap.get(doc.folderId)}
              viewMode="grid"
              matchedInOcr={matchedInOcr}
              onOpen={onOpenDoc}
              onRename={onRenameDoc}
              onMove={onMoveDoc}
              onRunOcr={onRunOcr}
              onDownloadPdf={onDownloadPdf}
              onDelete={onDeleteDoc}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filteredDocs.map(({ doc, matchedInOcr }) => (
            <DocumentCard
              key={doc.id}
              doc={doc}
              folder={folderMap.get(doc.folderId)}
              viewMode="list"
              matchedInOcr={matchedInOcr}
              onOpen={onOpenDoc}
              onRename={onRenameDoc}
              onMove={onMoveDoc}
              onRunOcr={onRunOcr}
              onDownloadPdf={onDownloadPdf}
              onDelete={onDeleteDoc}
            />
          ))}
        </div>
      )}

      {/* Signature Periwinkle "New Scan" floating rounded-2xl button matching screenshot */}
      <button
        type="button"
        onClick={onNewScan}
        className="fixed bottom-[86px] md:bottom-7 right-4 md:right-8 z-20 inline-flex items-center gap-2.5 px-5 py-3.5 rounded-[18px] bg-[#98A2FF] hover:bg-[#AAB2FF] text-[#0F1322] text-[14.5px] font-bold shadow-fab active:scale-95 transition-all"
      >
        <ScanDocIcon className="w-[20px] h-[20px]" />
        <span>New Scan</span>
      </button>
    </div>
  );
};
