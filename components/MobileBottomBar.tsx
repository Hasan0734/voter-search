"use client";

interface Props {
  onSearch: () => void;
  onLists: () => void;
  onUpload: () => void;
}

function Icon({ d }: { d: string }) {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

export default function MobileBottomBar({ onSearch, onLists, onUpload }: Props) {
  return (
    <nav className="mobile-bar" aria-label="মোবাইল নেভিগেশন">
      <button type="button" onClick={onSearch}>
        <Icon d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm10 17-4.35-4.35" />
        খুঁজুন
      </button>
      <button type="button" onClick={onLists}>
        <Icon d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
        তালিকা
      </button>
      <button type="button" onClick={onUpload}>
        <Icon d="M12 16V4m0 0 4 4m-4-4L8 8M4 20h16" />
        আপলোড
      </button>
    </nav>
  );
}
