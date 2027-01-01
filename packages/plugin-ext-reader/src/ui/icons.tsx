import type { ReactNode } from 'react';

type ReaderIconProps = {
  size?: number;
  'aria-hidden'?: boolean | 'true' | 'false';
};

function ReaderIcon({
  size = 24,
  children,
  'aria-hidden': ariaHidden = true,
}: ReaderIconProps & { children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={ariaHidden}
    >
      {children}
    </svg>
  );
}

export function BookOpen(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <path d="M12 7v14" />
      <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />
    </ReaderIcon>
  );
}

export function ChevronLeft(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <path d="m15 18-6-6 6-6" />
    </ReaderIcon>
  );
}

export function ChevronRight(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <path d="m9 18 6-6-6-6" />
    </ReaderIcon>
  );
}

export function ZoomIn(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <circle cx="11" cy="11" r="8" />
      <line x1="21" x2="16.65" y1="21" y2="16.65" />
      <line x1="11" x2="11" y1="8" y2="14" />
      <line x1="8" x2="14" y1="11" y2="11" />
    </ReaderIcon>
  );
}

export function ZoomOut(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <circle cx="11" cy="11" r="8" />
      <line x1="21" x2="16.65" y1="21" y2="16.65" />
      <line x1="8" x2="14" y1="11" y2="11" />
    </ReaderIcon>
  );
}

export function List(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <path d="M3 5h.01" />
      <path d="M3 12h.01" />
      <path d="M3 19h.01" />
      <path d="M8 5h13" />
      <path d="M8 12h13" />
      <path d="M8 19h13" />
    </ReaderIcon>
  );
}

export function Search(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <path d="m21 21-4.34-4.34" />
      <circle cx="11" cy="11" r="8" />
    </ReaderIcon>
  );
}

export function Bookmark(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
    </ReaderIcon>
  );
}

export function BookmarkCheck(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z" />
      <path d="m9 10 2 2 4-4" />
    </ReaderIcon>
  );
}

export function MoreHorizontal(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </ReaderIcon>
  );
}

export function ChevronUp(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <path d="m18 15-6-6-6 6" />
    </ReaderIcon>
  );
}

export function ChevronDown(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <path d="m6 9 6 6 6-6" />
    </ReaderIcon>
  );
}

export function Maximize(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <path d="M8 3H5a2 2 0 0 0-2 2v3" />
      <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
      <path d="M3 16v3a2 2 0 0 0 2 2h3" />
      <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
    </ReaderIcon>
  );
}

export function Moon(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </ReaderIcon>
  );
}

export function Rows3(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <rect width="18" height="4" x="3" y="4" rx="1" />
      <rect width="18" height="4" x="3" y="10" rx="1" />
      <rect width="18" height="4" x="3" y="16" rx="1" />
    </ReaderIcon>
  );
}

export function RectangleVertical(props: ReaderIconProps) {
  return (
    <ReaderIcon {...props}>
      <rect width="12" height="20" x="6" y="2" rx="2" />
    </ReaderIcon>
  );
}
