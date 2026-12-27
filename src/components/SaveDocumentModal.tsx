import React, { useState } from 'react';
import { X, Save, FileCheck2, Loader2 } from 'lucide-react';
import { Folder } from '../types';

interface SaveDocumentModalProps {
  defaultTitle: string;
  defaultFolderId: string;
  pageCount: number;
  thumbnailUrl?: string;
  folders: Folder[];
  saving?: boolean;
  heading?: string;
  onCancel: () => void;
  onSave: (title: string, folderId: string) => void;
}

export const SaveDocumentModal: React.FC<SaveDocumentModalProps> = ({
  defaultTitle,
  defaultFolderId,
  pageCount,
  thumbnailUrl,
  folders,
  saving = false,
  heading = 'Save Document',
  onCancel,
  onSave,
}) => {
  const [title, setTitle] = useState(defaultTitle);
  const [folderId, setFolderId] = useState(
    folders.some((f) => f.id === defaultFolderId) ? defaultFolderId : folders[0]?.id ?? 'notes'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim() || defaultTitle;
    onSave(trimmed, folderId);
  };

  return (
    <div className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1C2337] border border-[#E2E8F0] dark:border-[#2A334A] shadow-2xl p-5 animate-scale-in">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-brand-50 dark:bg-brand-500/15 flex items-center justify-center text-brand-600 dark:text-brand-400">
              <FileCheck2 className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{heading}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pageCount} {pageCount === 1 ? 'page' : 'pages'} ready
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {thumbnailUrl && (
            <div className="flex items-center gap-3.5 p-3 rounded-xl bg-slate-50 dark:bg-[#14192D]/70 border border-[#E2E8F0] dark:border-[#273047]">
              <img
                src={thumbnailUrl}
                alt="Preview"
                className="w-12 h-16 rounded-lg object-cover border border-slate-200 dark:border-[#2A334A] bg-white"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  Ready for Library
                </p>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate mt-0.5">
                  {title || defaultTitle}
                </p>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Document Name
            </label>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#14192D] border border-[#E2E8F0] dark:border-[#2A334A] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
              Folder
            </label>
            <div className="flex flex-wrap gap-2">
              {folders.map((folder) => {
                const active = folderId === folder.id;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => setFolderId(folder.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                      active
                        ? 'bg-brand-600 border-brand-600 text-white shadow-sm'
                        : 'bg-slate-50 dark:bg-[#14192D] border-[#E2E8F0] dark:border-[#2A334A] text-slate-600 dark:text-slate-300 hover:border-brand-300'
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
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onCancel}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white shadow-sm transition-colors"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'Saving...' : 'Save to Library'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
