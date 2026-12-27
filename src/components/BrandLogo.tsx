import React from 'react';

interface BrandLogoProps {
  className?: string;
}

/** Official RepoScanner logo mark matching the Android app: viewfinder brackets + document sheet + scan bar */
export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <rect width="64" height="64" rx="15" className="fill-[#1C2047] dark:fill-[#1A1F40]" />
    <rect
      x="1"
      y="1"
      width="62"
      height="62"
      rx="14"
      stroke="#3D399C"
      strokeOpacity="0.45"
      strokeWidth="1.5"
    />
    {/* Corner viewfinder brackets */}
    <path
      d="M13 22v-6a3 3 0 0 1 3-3h6M42 13h6a3 3 0 0 1 3 3v6M51 42v6a3 3 0 0 1-3 3h-6M22 51h-6a3 3 0 0 1-3-3v-6"
      stroke="#D5DAFF"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Document sheet */}
    <path
      d="M22 19h14l6 6v20a2 2 0 0 1-2 2H22a2 2 0 0 1-2-2V21a2 2 0 0 1 2-2Z"
      fill="#F3F5FF"
    />
    <path d="M36 19v6h6" fill="#C7CDFF" />
    {/* Document lines */}
    <rect x="24" y="27.5" width="13.5" height="2.4" rx="1.2" fill="#2A2F63" opacity="0.55" />
    <rect x="24" y="34" width="11" height="2.4" rx="1.2" fill="#2A2F63" opacity="0.45" />
    <rect x="24" y="39.5" width="13.5" height="2.4" rx="1.2" fill="#2A2F63" opacity="0.45" />
    {/* Scan beam */}
    <rect x="11" y="30.5" width="42" height="3" rx="1.5" fill="#98A2FF" />
  </svg>
);

/** Crisp compact scan-document icon used inside the Scan pill & New Scan FAB (matches screenshot) */
export const ScanDocIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <rect x="7.5" y="7" width="9" height="10" rx="1.2" stroke="currentColor" strokeWidth="1.6" />
    <line x1="9.8" y1="10" x2="14.2" y2="10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    <line x1="9.8" y1="12.5" x2="14.2" y2="12.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    <line x1="9.8" y1="15" x2="12.8" y2="15" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);
