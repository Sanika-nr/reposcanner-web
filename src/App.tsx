import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  ActiveModal,
  DocumentItem,
  Folder,
  NavTab,
  SortOption,
  ToastItem,
  ViewMode,
} from './types';
import { DEFAULT_FOLDERS } from './constants';
import { createId, defaultDocTitle, sanitizeFilename, triggerDownloadBlob } from './utils/format';
import { importFileAsDocument, importMultipleImagesAsDocument } from './utils/fileImport';
import { revokePageUrls } from './utils/pdfUtils';
import { LayoutShell } from './components/LayoutShell';
import { LibraryScreen } from './components/LibraryScreen';
import { ToolboxScreen } from './components/ToolboxScreen';
import { ScannerModal } from './components/ScannerModal';
import { DocumentViewer } from './components/DocumentViewer';
import { NewFolderModal } from './components/NewFolderModal';
import { MoveFolderModal, RenameModal } from './components/RenameMoveModal';
import { OcrModal } from './components/OcrModal';
import { ToastContainer } from './components/ToastContainer';
import { IdCardModal } from './components/tools/IdCardModal';
import { BookSplitModal } from './components/tools/BookSplitModal';
import { QrScannerModal } from './components/tools/QrScannerModal';
import { MergePdfModal } from './components/tools/MergePdfModal';
import { CompressPdfModal } from './components/tools/CompressPdfModal';
import { WatermarkPdfModal } from './components/tools/WatermarkPdfModal';
import { CollageModal } from './components/tools/CollageModal';

function revokeDocumentUrls(doc: DocumentItem): void {
  doc.pages.forEach(revokePageUrls);
  if (doc.pdfUrl.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(doc.pdfUrl);
    } catch {
      // ignore
    }
  }
  if (doc.thumbnailUrl && doc.thumbnailUrl.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(doc.thumbnailUrl);
    } catch {
      // ignore
    }
  }
}

export const App: React.FC = () => {
  // All state lives strictly in memory for the current session (no localStorage/sessionStorage/IndexedDB)
  const [darkMode, setDarkMode] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>('library');
  const [folders, setFolders] = useState<Folder[]>(DEFAULT_FOLDERS);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [openDocId, setOpenDocId] = useState<string | null>(null);
  const [renamingDoc, setRenamingDoc] = useState<DocumentItem | null>(null);
  const [movingDoc, setMovingDoc] = useState<DocumentItem | null>(null);
  const [ocrTargetDoc, setOcrTargetDoc] = useState<DocumentItem | null>(null);
  const [importing, setImporting] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const importInputRef = useRef<HTMLInputElement>(null);
  const docsRef = useRef<DocumentItem[]>([]);
  docsRef.current = documents;

  // Toggle dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  // Clean up all remaining blob URLs on unmount
  useEffect(() => {
    return () => {
      docsRef.current.forEach(revokeDocumentUrls);
    };
  }, []);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = createId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const folderMap = useMemo(() => {
    const map = new Map<string, Folder>();
    folders.forEach((f) => map.set(f.id, f));
    return map;
  }, [folders]);

  const openDoc = useMemo(
    () => documents.find((d) => d.id === openDocId) ?? null,
    [documents, openDocId]
  );

  const handleAddDocument = useCallback((doc: DocumentItem) => {
    setDocuments((prev) => [doc, ...prev]);
    setActiveTab('library');
  }, []);

  const handleUpdateDocument = useCallback((updated: DocumentItem) => {
    setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  }, []);

  const handleRenameSave = useCallback(
    (docId: string, newTitle: string) => {
      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, title: newTitle, updatedAt: Date.now() } : d))
      );
      notify(`Renamed to "${newTitle}".`, 'success');
    },
    [notify]
  );

  const handleMoveSave = useCallback(
    (docId: string, folderId: string) => {
      const targetName = folderMap.get(folderId)?.name ?? 'folder';
      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, folderId, updatedAt: Date.now() } : d))
      );
      notify(`Moved to ${targetName}.`, 'success');
    },
    [folderMap, notify]
  );

  const handleUpdateDocOcr = useCallback((docId: string, ocrText: string) => {
    setDocuments((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, ocrText, updatedAt: Date.now() } : d))
    );
  }, []);

  const handleDeleteDocument = useCallback(
    (doc: DocumentItem) => {
      revokeDocumentUrls(doc);
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      if (openDocId === doc.id) setOpenDocId(null);
      notify(`Deleted "${doc.title}".`, 'info');
    },
    [openDocId, notify]
  );

  const handleDownloadPdf = useCallback(
    (doc: DocumentItem) => {
      triggerDownloadBlob(doc.pdfBlob, `${sanitizeFilename(doc.title)}.pdf`);
      notify(`Downloaded ${sanitizeFilename(doc.title)}.pdf`, 'success');
    },
    [notify]
  );

  const handleCreateFolder = useCallback(
    (name: string, color: string) => {
      const newFolder: Folder = {
        id: createId('fld'),
        name,
        color,
      };
      setFolders((prev) => [...prev, newFolder]);
      setSelectedFolderId(newFolder.id);
      notify(`Created folder "${name}".`, 'success');
    },
    [notify]
  );

  const handleTriggerImport = useCallback(() => {
    importInputRef.current?.click();
  }, []);

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setImporting(true);
    try {
      const pdfFiles = files.filter(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
      );
      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      const defaultFolder =
        selectedFolderId !== 'all' ? selectedFolderId : folders[0]?.id ?? 'notes';

      let addedCount = 0;

      for (const pdf of pdfFiles) {
        const doc = await importFileAsDocument(pdf, defaultFolder);
        setDocuments((prev) => [doc, ...prev]);
        addedCount++;
      }

      if (imageFiles.length === 1) {
        const doc = await importFileAsDocument(imageFiles[0], defaultFolder);
        setDocuments((prev) => [doc, ...prev]);
        addedCount++;
      } else if (imageFiles.length > 1) {
        const doc = await importMultipleImagesAsDocument(
          imageFiles,
          defaultDocTitle('Imported Images'),
          defaultFolder,
          'original'
        );
        setDocuments((prev) => [doc, ...prev]);
        addedCount++;
      }

      if (addedCount > 0) {
        setActiveTab('library');
        notify(
          `Imported ${addedCount} ${addedCount === 1 ? 'document' : 'documents'} into Library.`,
          'success'
        );
      } else {
        notify('Please choose valid PDF or image files.', 'info');
      }
    } catch {
      notify('Failed to import one or more files. Ensure PDFs are not encrypted.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleRunOcrOnDoc = useCallback((doc: DocumentItem) => {
    setOcrTargetDoc(doc);
    setActiveModal('ocr');
  }, []);

  return (
    <>
      <input
        ref={importInputRef}
        type="file"
        accept="application/pdf,image/*"
        multiple
        onChange={handleImportFiles}
        className="hidden"
      />

      <LayoutShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenScan={() => setActiveModal('scanner')}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        documentCount={documents.length}
        sortBy={sortBy}
        onSortChange={setSortBy}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      >
        {activeTab === 'library' ? (
          <LibraryScreen
            documents={documents}
            folders={folders}
            selectedFolderId={selectedFolderId}
            onSelectFolder={setSelectedFolderId}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            sortBy={sortBy}
            onSortChange={setSortBy}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onNewFolder={() => setActiveModal('newFolder')}
            onNewScan={() => setActiveModal('scanner')}
            onQuickImport={handleTriggerImport}
            onQuickIdCard={() => setActiveModal('idcard')}
            onOpenDoc={(doc) => setOpenDocId(doc.id)}
            onRenameDoc={setRenamingDoc}
            onMoveDoc={setMovingDoc}
            onRunOcr={handleRunOcrOnDoc}
            onDownloadPdf={handleDownloadPdf}
            onDeleteDoc={handleDeleteDocument}
          />
        ) : (
          <ToolboxScreen
            onOpenTool={(tool) => {
              if (tool === 'ocr') setOcrTargetDoc(null);
              setActiveModal(tool);
            }}
            onImportFiles={handleTriggerImport}
          />
        )}
      </LayoutShell>

      {/* Importing overlay */}
      {importing && (
        <div className="fixed inset-0 z-[85] bg-slate-900/50 backdrop-blur-xs flex flex-col items-center justify-center gap-3 text-white animate-fade-in">
          <div className="px-6 py-5 rounded-2xl bg-slate-900/90 border border-slate-700 flex items-center gap-3 shadow-2xl">
            <Loader2 className="w-6 h-6 text-cyanaccent-400 animate-spin" />
            <div>
              <p className="text-sm font-bold">Importing files...</p>
              <p className="text-xs text-slate-400">Rendering thumbnails locally</p>
            </div>
          </div>
        </div>
      )}

      {/* Document Viewer */}
      {openDoc && (
        <DocumentViewer
          doc={openDoc}
          folder={folderMap.get(openDoc.folderId)}
          onBack={() => setOpenDocId(null)}
          onUpdateDoc={handleUpdateDocument}
          onRename={setRenamingDoc}
          onMove={setMovingDoc}
          onRunOcr={handleRunOcrOnDoc}
          onDelete={handleDeleteDocument}
          onNotify={notify}
        />
      )}

      {/* Modals */}
      {activeModal === 'scanner' && (
        <ScannerModal
          folders={folders}
          defaultFolderId={selectedFolderId !== 'all' ? selectedFolderId : 'notes'}
          onClose={() => setActiveModal(null)}
          onSaveDocument={handleAddDocument}
          onNotify={notify}
        />
      )}

      {activeModal === 'idcard' && (
        <IdCardModal
          folders={folders}
          onClose={() => setActiveModal(null)}
          onSaveDocument={handleAddDocument}
          onNotify={notify}
        />
      )}

      {activeModal === 'booksplit' && (
        <BookSplitModal
          folders={folders}
          onClose={() => setActiveModal(null)}
          onSaveDocument={handleAddDocument}
          onNotify={notify}
        />
      )}

      {activeModal === 'qr' && (
        <QrScannerModal onClose={() => setActiveModal(null)} onNotify={notify} />
      )}

      {activeModal === 'ocr' && (
        <OcrModal
          targetDoc={ocrTargetDoc}
          folders={folders}
          onClose={() => {
            setActiveModal(null);
            setOcrTargetDoc(null);
          }}
          onUpdateDocOcr={handleUpdateDocOcr}
          onSaveAsNewDoc={handleAddDocument}
          onNotify={notify}
        />
      )}

      {activeModal === 'merge' && (
        <MergePdfModal
          documents={documents}
          folders={folders}
          onClose={() => setActiveModal(null)}
          onSaveDocument={handleAddDocument}
          onNotify={notify}
        />
      )}

      {activeModal === 'compress' && (
        <CompressPdfModal
          documents={documents}
          folders={folders}
          onClose={() => setActiveModal(null)}
          onSaveDocument={handleAddDocument}
          onNotify={notify}
        />
      )}

      {activeModal === 'watermark' && (
        <WatermarkPdfModal
          documents={documents}
          folders={folders}
          onClose={() => setActiveModal(null)}
          onSaveDocument={handleAddDocument}
          onNotify={notify}
        />
      )}

      {activeModal === 'collage' && (
        <CollageModal
          folders={folders}
          onClose={() => setActiveModal(null)}
          onSaveDocument={handleAddDocument}
          onNotify={notify}
        />
      )}

      {activeModal === 'newFolder' && (
        <NewFolderModal
          onClose={() => setActiveModal(null)}
          onCreate={handleCreateFolder}
        />
      )}

      {renamingDoc && (
        <RenameModal
          doc={renamingDoc}
          onClose={() => setRenamingDoc(null)}
          onSave={(title) => handleRenameSave(renamingDoc.id, title)}
        />
      )}

      {movingDoc && (
        <MoveFolderModal
          doc={movingDoc}
          folders={folders}
          onClose={() => setMovingDoc(null)}
          onMove={(folderId) => handleMoveSave(movingDoc.id, folderId)}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
};

export default App;
