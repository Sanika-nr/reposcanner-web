import React from 'react';
import {
  IdCard,
  BookOpen,
  QrCode,
  Type,
  FilePlus2,
  GitMerge,
  Minimize2,
  PictureInPicture2,
  LayoutGrid,
} from 'lucide-react';
import { ActiveModal } from '../types';
import { ScanDocIcon } from './BrandLogo';

interface ToolboxScreenProps {
  onOpenTool: (tool: Exclude<ActiveModal, null | 'newFolder'>) => void;
  onImportFiles: () => void;
}

interface ToolItem {
  id: string;
  title: string;
  description: string;
  icon: React.FC<{ className?: string }>;
  circleClass: string;
  iconClass: string;
  onClick: () => void;
}

export const ToolboxScreen: React.FC<ToolboxScreenProps> = ({ onOpenTool, onImportFiles }) => {
  const captureTools: ToolItem[] = [
    {
      id: 'smart-scan',
      title: 'Smart Scan',
      description: 'Auto-crop docs & receipts',
      icon: ScanDocIcon,
      circleClass: 'bg-[#EEF0FF] dark:bg-[#2C2F57]',
      iconClass: 'text-[#3D399C] dark:text-[#8E95FF]',
      onClick: () => onOpenTool('scanner'),
    },
    {
      id: 'id-card',
      title: 'ID Card',
      description: '1-side or 2-side A4 layout',
      icon: IdCard,
      circleClass: 'bg-[#E0F7FC] dark:bg-[#193A49]',
      iconClass: 'text-[#0284C7] dark:text-[#22C3E6]',
      onClick: () => onOpenTool('idcard'),
    },
    {
      id: 'book-split',
      title: 'Book Split',
      description: 'Auto-split left & right pages',
      icon: BookOpen,
      circleClass: 'bg-[#FEF3C7] dark:bg-[#3C3321]',
      iconClass: 'text-[#D97706] dark:text-[#F5C13A]',
      onClick: () => onOpenTool('booksplit'),
    },
    {
      id: 'qr',
      title: 'QR & Barcode',
      description: 'Scan codes & links',
      icon: QrCode,
      circleClass: 'bg-[#EEF0FF] dark:bg-[#272D53]',
      iconClass: 'text-[#4F46E5] dark:text-[#8B96FF]',
      onClick: () => onOpenTool('qr'),
    },
    {
      id: 'ocr',
      title: 'Extract Text',
      description: 'Scan straight to OCR',
      icon: Type,
      circleClass: 'bg-[#F0EEFF] dark:bg-[#2E2952]',
      iconClass: 'text-[#6D28D9] dark:text-[#A9A4FF]',
      onClick: () => onOpenTool('ocr'),
    },
  ];

  const studioTools: ToolItem[] = [
    {
      id: 'import',
      title: 'Import Files',
      description: 'Add PDFs or images',
      icon: FilePlus2,
      circleClass: 'bg-[#E0F2FE] dark:bg-[#1B3A4E]',
      iconClass: 'text-[#0284C7] dark:text-[#38BDF8]',
      onClick: onImportFiles,
    },
    {
      id: 'merge',
      title: 'Merge PDFs',
      description: 'Combine multiple files',
      icon: GitMerge,
      circleClass: 'bg-[#EEF0FF] dark:bg-[#2D2F59]',
      iconClass: 'text-[#4F46E5] dark:text-[#8D94FF]',
      onClick: () => onOpenTool('merge'),
    },
    {
      id: 'compress',
      title: 'Compress',
      description: 'Reduce PDF file size',
      icon: Minimize2,
      circleClass: 'bg-[#FEF3C7] dark:bg-[#3C3321]',
      iconClass: 'text-[#D97706] dark:text-[#F2BD39]',
      onClick: () => onOpenTool('compress'),
    },
    {
      id: 'watermark',
      title: 'Watermark',
      description: 'Stamp custom text',
      icon: PictureInPicture2,
      circleClass: 'bg-[#F3E8FF] dark:bg-[#362652]',
      iconClass: 'text-[#9333EA] dark:text-[#B57CFF]',
      onClick: () => onOpenTool('watermark'),
    },
    {
      id: 'collage',
      title: 'Photo Collage',
      description: '2–4 images on one page',
      icon: LayoutGrid,
      circleClass: 'bg-[#E0F2FE] dark:bg-[#1B3A4E]',
      iconClass: 'text-[#0284C7] dark:text-[#38BDF8]',
      onClick: () => onOpenTool('collage'),
    },
  ];

  const renderGrid = (items: ToolItem[]) => (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 md:gap-4">
      {items.map((tool) => {
        const Icon = tool.icon;
        return (
          <button
            key={tool.id}
            type="button"
            onClick={tool.onClick}
            className="group text-left p-3 sm:p-4 md:p-5 rounded-2xl bg-white dark:bg-[#1C2337] border border-slate-200 dark:border-[#2A334A] hover:border-brand-400 dark:hover:border-[#5D5AD6] hover:bg-slate-50/70 dark:hover:bg-[#222A40] transition-all flex items-center gap-2.5 sm:gap-3.5 active:scale-[0.98]"
          >
            <div
              className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full ${tool.circleClass} flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform`}
            >
              <Icon className={`w-[18px] h-[18px] sm:w-[22px] sm:h-[22px] ${tool.iconClass}`} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-[13px] sm:text-[15px] font-bold text-slate-900 dark:text-white leading-tight group-hover:text-brand-600 dark:group-hover:text-[#98A2FF] transition-colors">
                {tool.title}
              </h3>
              <p className="text-[11px] sm:text-[12.5px] text-slate-500 dark:text-[#8E98B3] mt-0.5 leading-snug">
                {tool.description}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="px-3.5 md:px-7 py-5 md:py-7 max-w-5xl mx-auto">
      <section className="mb-7">
        <h2 className="text-[15px] font-bold text-slate-800 dark:text-[#E8ECFA] mb-3 px-0.5">
          Capture &amp; Scan
        </h2>
        {renderGrid(captureTools)}
      </section>

      <section>
        <h2 className="text-[15px] font-bold text-slate-800 dark:text-[#E8ECFA] mb-3 px-0.5">
          Files &amp; PDF Studio
        </h2>
        {renderGrid(studioTools)}
      </section>
    </div>
  );
};
