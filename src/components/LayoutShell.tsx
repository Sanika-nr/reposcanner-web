import React, { useEffect, useRef, useState } from 'react';
import { Folder, Briefcase, Sun, Moon, List, LayoutGrid, ListFilter, Check } from 'lucide-react';
import { NavTab, SortOption, ViewMode } from '../types';
import { BrandLogo, ScanDocIcon } from './BrandLogo';

interface LayoutShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenScan: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  documentCount: number;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  children: React.ReactNode;
}

const SORT_LABELS: { id: SortOption; label: string }[] = [
  { id: 'newest', label: 'Newest' },
  { id: 'oldest', label: 'Oldest' },
  { id: 'name', label: 'Name A–Z' },
  { id: 'pages', label: 'Page Count' },
];

export const LayoutShell: React.FC<LayoutShellProps> = ({
  activeTab,
  onSelectTab,
  onOpenScan,
  darkMode,
  onToggleDarkMode,
  documentCount,
  sortBy,
  onSortChange,
  viewMode,
  onViewModeChange,
  children,
}) => {
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sortMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [sortMenuOpen]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6FB] dark:bg-[#0F1322] text-slate-900 dark:text-[#EEF0FA] transition-colors duration-200">
      {/* Top Bar — matches RepoScanner Android header cleanly (no Settings gear / no About) */}
      <header className="sticky top-0 z-30 h-14 md:h-16 bg-white/95 dark:bg-[#0F1322]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-[#1D2338]">
        <div className="h-full px-4 md:px-6 flex items-center justify-between max-w-[1600px] mx-auto">
          {activeTab === 'toolbox' ? (
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Toolbox
            </h1>
          ) : (
            <button
              type="button"
              onClick={() => onSelectTab('library')}
              className="flex items-center gap-2.5 focus:outline-none"
            >
              <BrandLogo className="w-8 h-8 rounded-[9px] shadow-sm" />
              <span className="text-[19px] font-bold tracking-tight text-slate-900 dark:text-white">
                RepoScanner
              </span>
            </button>
          )}

          {/* Header right icons — exact minimalist icon row from screenshot */}
          <div className="flex items-center gap-1 md:gap-1.5">
            {activeTab === 'library' && (
              <>
                <div ref={sortRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setSortMenuOpen((v) => !v)}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-[#AEB6CC] hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1C2337] transition-colors"
                    aria-label="Sort documents"
                    title="Sort documents"
                  >
                    <ListFilter className="w-[21px] h-[21px]" />
                  </button>
                  {sortMenuOpen && (
                    <div className="absolute right-0 top-full mt-1.5 w-40 rounded-xl bg-white dark:bg-[#1C2337] border border-slate-200 dark:border-[#2A334A] shadow-xl py-1 z-40 animate-scale-in">
                      {SORT_LABELS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onSortChange(opt.id);
                            setSortMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold transition-colors ${
                            sortBy === opt.id
                              ? 'text-brand-600 dark:text-[#98A2FF] bg-brand-50/70 dark:bg-[#272D53]'
                              : 'text-slate-700 dark:text-[#D9DEEE] hover:bg-slate-50 dark:hover:bg-[#232B42]'
                          }`}
                        >
                          <span>{opt.label}</span>
                          {sortBy === opt.id && <Check className="w-3.5 h-3.5" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onViewModeChange(viewMode === 'grid' ? 'list' : 'grid')}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-[#AEB6CC] hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1C2337] transition-colors"
                  aria-label={viewMode === 'grid' ? 'Switch to list view' : 'Switch to grid view'}
                  title={viewMode === 'grid' ? 'List view' : 'Grid view'}
                >
                  {viewMode === 'grid' ? (
                    <List className="w-[21px] h-[21px]" />
                  ) : (
                    <LayoutGrid className="w-[20px] h-[20px]" />
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onToggleDarkMode}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-[#AEB6CC] hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1C2337] transition-colors"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? 'Light Mode' : 'Dark Mode'}
            >
              {darkMode ? <Sun className="w-[21px] h-[21px]" /> : <Moon className="w-[20px] h-[20px]" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Layout */}
      <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
        {/* Desktop Left Sidebar */}
        <aside className="hidden md:flex md:flex-col w-60 shrink-0 border-r border-slate-200/80 dark:border-[#1D2338] bg-white/70 dark:bg-[#14192D] p-4 sticky top-16 h-[calc(100vh-4rem)]">
          <nav className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => onSelectTab('library')}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-semibold transition-all ${
                activeTab === 'library'
                  ? 'bg-[#3D399C] text-white shadow-sm'
                  : 'text-slate-600 dark:text-[#AEB6CC] hover:bg-slate-100 dark:hover:bg-[#1C2337] dark:hover:text-white'
              }`}
            >
              <Folder className={`w-[18px] h-[18px] ${activeTab === 'library' ? 'fill-white/90' : ''}`} />
              <span className="flex-1 text-left">Library</span>
              {documentCount > 0 && (
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                    activeTab === 'library'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 dark:bg-[#222A40] text-slate-600 dark:text-[#AEB6CC]'
                  }`}
                >
                  {documentCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenScan}
              className="flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-bold bg-[#98A2FF] hover:bg-[#AAB2FF] text-[#0F1322] shadow-sm transition-all my-1"
            >
              <ScanDocIcon className="w-[19px] h-[19px]" />
              <span className="flex-1 text-left">Scan</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('toolbox')}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-semibold transition-all ${
                activeTab === 'toolbox'
                  ? 'bg-[#3D399C] text-white shadow-sm'
                  : 'text-slate-600 dark:text-[#AEB6CC] hover:bg-slate-100 dark:hover:bg-[#1C2337] dark:hover:text-white'
              }`}
            >
              <Briefcase className={`w-[18px] h-[18px] ${activeTab === 'toolbox' ? 'fill-white/90' : ''}`} />
              <span className="flex-1 text-left">Toolbox</span>
            </button>
          </nav>

          <div className="mt-auto pt-4 border-t border-slate-200/80 dark:border-[#1F273E]">
            <p className="text-[11px] text-center text-slate-400 dark:text-[#6D7792] leading-relaxed">
              In-memory session only. Download PDFs or images before refreshing.
            </p>
          </div>
        </aside>

        {/* Main Panel */}
        <main className="flex-1 min-w-0 pb-24 md:pb-12">{children}</main>
      </div>

      {/* Mobile Bottom Navigation Bar — strictly follows active Light / Dark theme */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white dark:bg-[#14192D] border-t border-slate-200 dark:border-[#232B42] pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.06)] dark:shadow-[0_-4px_20px_rgba(0,0,0,0.35)] transition-colors duration-200">
        <div className="grid grid-cols-3 h-[70px] max-w-md mx-auto">
          <button
            type="button"
            onClick={() => onSelectTab('library')}
            className="flex flex-col items-center justify-center gap-1 transition-colors"
          >
            <span
              className={`w-16 h-8 rounded-full flex items-center justify-center transition-colors ${
                activeTab === 'library'
                  ? 'bg-[#3D399C] text-white'
                  : 'text-slate-500 dark:text-[#98A2B8]'
              }`}
            >
              <Folder className={`w-5 h-5 ${activeTab === 'library' ? 'fill-white' : ''}`} />
            </span>
            <span
              className={`text-[11px] font-semibold ${
                activeTab === 'library'
                  ? 'text-[#3D399C] dark:text-[#B5BDFF]'
                  : 'text-slate-500 dark:text-[#98A2B8]'
              }`}
            >
              Library
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenScan}
            className="flex flex-col items-center justify-center gap-1 transition-transform active:scale-95"
          >
            <span className="w-16 h-8 rounded-full bg-[#3D399C] text-white dark:bg-[#98A2FF] dark:text-[#0F1322] flex items-center justify-center shadow-sm transition-colors">
              <ScanDocIcon className="w-[19px] h-[19px]" />
            </span>
            <span className="text-[11px] font-semibold text-[#3D399C] dark:text-[#98A2FF]">Scan</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('toolbox')}
            className="flex flex-col items-center justify-center gap-1 transition-colors"
          >
            <span
              className={`w-16 h-8 rounded-full flex items-center justify-center transition-colors ${
                activeTab === 'toolbox'
                  ? 'bg-[#3D399C] text-white'
                  : 'text-slate-500 dark:text-[#98A2B8]'
              }`}
            >
              <Briefcase className={`w-5 h-5 ${activeTab === 'toolbox' ? 'fill-white' : ''}`} />
            </span>
            <span
              className={`text-[11px] font-semibold ${
                activeTab === 'toolbox'
                  ? 'text-[#3D399C] dark:text-[#B5BDFF]'
                  : 'text-slate-500 dark:text-[#98A2B8]'
              }`}
            >
              Toolbox
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
};
