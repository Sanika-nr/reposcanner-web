import React, { useState } from 'react';
import { X, Pencil, FolderInput, Check } from 'lucide-react';
import { DocumentItem, Folder } from '../types';

interface RenameModalProps {
  doc: DocumentItem;
  onClose: () => void;
  onSave: (title: string) => void;
}

export const RenameModal: React.FC<RenameModalProps> = ({ doc, onClose, onSave }) => {
  const [title, setTitle] = useState(doc.title);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    onSave(clean);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1C2337] border border-[#E2E8F0] dark:border-[#2A334A] shadow-2xl p-5 animate-scale-in">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-brand-50 dark:bg-brand-500/15 flex items-center justify-center text-brand-600 dark:text-brand-400">
              <Pencil className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Rename Document</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#14192D] border border-[#E2E8F0] dark:border-[#2A334A] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim()}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white"
            >
              Save Name
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface MoveFolderModalProps {
  doc: DocumentItem;
  folders: Folder[];
  onClose: () => void;
  onMove: (folderId: string) => void;
}

export const MoveFolderModal: React.FC<MoveFolderModalProps> = ({ doc, folders, onClose, onMove }) => {
  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1C2337] border border-[#E2E8F0] dark:border-[#2A334A] shadow-2xl p-5 animate-scale-in">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-cyanaccent-50 dark:bg-cyanaccent-500/15 flex items-center justify-center text-cyanaccent-600 dark:text-cyanaccent-400">
              <FolderInput className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Move to Folder</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[240px]">{doc.title}</p>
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

        <div className="space-y-1.5 max-h-64 overflow-y-auto">
          {folders.map((folder) => {
            const active = doc.folderId === folder.id;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => {
                  onMove(folder.id);
                  onClose();
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-sm font-semibold transition-all ${
                  active
                    ? 'bg-brand-50 dark:bg-brand-950/50 border-brand-300 dark:border-brand-700 text-brand-700 dark:text-brand-300'
                    : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: folder.color }} />
                  {folder.name}
                </span>
                {active && <Check className="w-4 h-4 text-brand-600 dark:text-brand-400" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
