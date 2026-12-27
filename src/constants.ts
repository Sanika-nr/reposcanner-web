import { FilterType, Folder } from './types';

// Exact folder order & dot colors matching RepoScanner Android screenshot
export const DEFAULT_FOLDERS: Folder[] = [
  { id: 'ids', name: 'IDs', color: '#2563EB', isDefault: true },
  { id: 'notes', name: 'Notes', color: '#F59E0B', isDefault: true },
  { id: 'receipts', name: 'Receipts', color: '#5D5AD6', isDefault: true },
];

export const FOLDER_COLOR_PALETTE = [
  '#2563EB', // Blue
  '#F59E0B', // Amber
  '#5D5AD6', // Royal Indigo
  '#98A2FF', // Periwinkle
  '#22C3E6', // Cyan
  '#10B981', // Emerald
  '#A855F7', // Purple
  '#EF4444', // Red
];

export const FILTER_OPTIONS: { id: FilterType; label: string; shortLabel: string; description: string }[] = [
  {
    id: 'magic',
    label: 'Magic AI',
    shortLabel: 'Magic AI',
    description: 'Auto shadow removal, pure white paper & crisp ink',
  },
  {
    id: 'super',
    label: 'Super Clear',
    shortLabel: 'Super',
    description: 'Ultra-bright office scan with bold readable text',
  },
  {
    id: 'color',
    label: 'Crisp Color',
    shortLabel: 'Color',
    description: 'Vivid colors with brightened white background',
  },
  {
    id: 'bw',
    label: 'B&W Pro',
    shortLabel: 'B&W',
    description: 'High-contrast black & white for clean documents',
  },
  {
    id: 'gray',
    label: 'Soft Gray',
    shortLabel: 'Gray',
    description: 'Balanced archival grayscale preserving shading',
  },
  {
    id: 'original',
    label: 'Original',
    shortLabel: 'Original',
    description: 'Unprocessed camera photo',
  },
];

// Standard A4 portrait dimensions in PDF points (72 dpi)
export const A4_WIDTH_PT = 595.28;
export const A4_HEIGHT_PT = 841.89;
