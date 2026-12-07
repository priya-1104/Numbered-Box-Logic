import React from 'react';

interface LogoProps {
  compact?: boolean;
  iconOnly?: boolean;
}

export const Logo: React.FC<LogoProps> = ({
  compact = false,
  iconOnly = false,
}) => {
  const iconSize = iconOnly ? 30 : compact ? 34 : 56;

  return (
    <div className="flex items-center gap-3 select-none min-w-0">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`shrink-0 ${
          iconOnly
            ? 'drop-shadow-[0_2px_6px_rgba(245,158,11,0.18)]'
            : 'drop-shadow-[0_8px_20px_rgba(245,158,11,0.24)]'
        }`}
      >
        {/* Back cyan crate (#2) */}
        <rect
          x="26"
          y="8"
          width="30"
          height="30"
          rx="6"
          fill="#0284C7"
          stroke="#7DD3FC"
          strokeWidth="2.5"
        />
        <rect x="30" y="12" width="22" height="22" rx="4" fill="#0EA5E9" />
        <text
          x="41"
          y="28"
          textAnchor="middle"
          fill="#F0F9FF"
          fontFamily="Outfit, sans-serif"
          fontWeight="800"
          fontSize="16"
        >
          2
        </text>

        {/* Front amber crate (#1) */}
        <rect
          x="8"
          y="24"
          width="32"
          height="32"
          rx="7"
          fill="#B45309"
          stroke="#FCD34D"
          strokeWidth="2.5"
        />
        <rect x="12" y="27" width="24" height="24" rx="4" fill="#F59E0B" />
        <circle
          cx="24"
          cy="39"
          r="9"
          fill="#0F172A"
          stroke="#FCD34D"
          strokeWidth="1.5"
        />
        <text
          x="24"
          y="44"
          textAnchor="middle"
          fill="#FFFBEB"
          fontFamily="Outfit, sans-serif"
          fontWeight="800"
          fontSize="14"
        >
          1
        </text>

        {/* Push arrow emblem */}
        <path
          d="M44 48H55M55 48L50.5 43.5M55 48L50.5 52.5"
          stroke="#10B981"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {!iconOnly &&
        (compact ? (
          <span className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap">
            Numbered Box Logic
          </span>
        ) : (
          <div className="flex flex-col min-w-0">
            <h1
              className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.04] bg-gradient-to-b from-white via-slate-100 to-slate-300 bg-clip-text text-transparent drop-shadow-[0_2px_16px_rgba(15,23,42,0.7)]"
              style={{ textWrap: 'balance' }}
            >
              Numbered Box Logic
            </h1>
            <span className="font-display text-base sm:text-xl font-bold text-amber-400 tracking-wide mt-1 drop-shadow-[0_1px_10px_rgba(245,158,11,0.28)]">
              Brain Challenge
            </span>
          </div>
        ))}
    </div>
  );
};
