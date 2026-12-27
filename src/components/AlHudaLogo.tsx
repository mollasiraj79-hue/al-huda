export function AlHudaLogo({
  variant = 'dark',
  compact = false,
}: {
  variant?: 'dark' | 'light';
  compact?: boolean;
}) {
  const primary = variant === 'light' ? '#FAF6EE' : '#0B3B2C';
  const gold = variant === 'light' ? '#D9B663' : '#B58D36';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      {/* Subtle 8-point Islamic geometric star emblem */}
      <svg
        width={compact ? 28 : 34}
        height={compact ? 28 : 34}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="7"
          y="7"
          width="22"
          height="22"
          rx="2"
          stroke={gold}
          strokeWidth="1.5"
        />
        <rect
          x="7"
          y="7"
          width="22"
          height="22"
          rx="2"
          transform="rotate(45 18 18)"
          stroke={gold}
          strokeWidth="1.5"
        />
        <circle cx="18" cy="18" r="5" fill={primary} stroke={gold} strokeWidth="1.2" />
        <path
          d="M19.8 15.2a3.3 3.3 0 1 0 0 5.6 2.6 2.6 0 1 1 0-5.6Z"
          fill={gold}
        />
      </svg>

      <span className="inline-flex items-baseline gap-2 leading-none">
        <span
          className={`font-latin-display font-semibold tracking-wider ${
            compact ? 'text-xl' : 'text-2xl'
          }`}
          style={{ color: primary }}
        >
          AL-HUDA
        </span>
        <span
          className={`font-arabic leading-none ${compact ? 'text-lg' : 'text-xl'}`}
          style={{ color: gold, lineHeight: 1 }}
        >
          الهدى
        </span>
      </span>
    </span>
  );
}
