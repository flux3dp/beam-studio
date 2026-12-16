import React from 'react';

export default function ShapeMaskIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      height="24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth="1.6"
      viewBox="0 0 24 24"
      width="24"
    >
      <rect height="14" rx="3" width="14" x="3" y="3" />
      <circle cx="14" cy="14" r="7" />
      <path d="M7.5 11.5 11.5 7.5M7.5 16 16 7.5M11 17 17 11" />
    </svg>
  );
}
