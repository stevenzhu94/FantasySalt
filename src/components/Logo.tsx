import { useId } from "react";

/** The Fantasy Salt mark: a pile of salt on two record bars. Same artwork as public/favicon.svg. */
export function Logo({ size = 24 }: { size?: number }) {
  // Unique gradient id: the header and an open share card can both be on the page.
  const grad = `salt-${useId()}`;
  return (
    <svg width={size} height={size} viewBox="0 0 180 180" aria-hidden="true" className="logo">
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#C9D3E3" />
        </linearGradient>
      </defs>
      <rect width="180" height="180" rx="36" fill="#0F1B2D" />
      <rect x="28" y="90" width="124" height="22" rx="11" fill="#E8742A" />
      <rect x="28" y="90" width="48" height="22" rx="11" fill="#5B97F2" />
      <rect x="28" y="124" width="124" height="22" rx="11" fill="#E8742A" />
      <rect x="28" y="124" width="94" height="22" rx="11" fill="#5B97F2" />
      <path d="M60 90 C86 90 92 42 112 42 C128 42 134 76 148.8 93.2 A11 11 0 0 0 141 90 Z" fill={`url(#${grad})`} />
    </svg>
  );
}
