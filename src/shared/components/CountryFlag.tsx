import React from "react";

export interface CountryFlagProps {
  code: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CountryFlagProps["size"]>, string> = {
  sm: "w-[18px] h-3",
  md: "w-6 h-4",
  lg: "w-8 h-[22px]",
};

const PILL_TEXT_CLASSES: Record<NonNullable<CountryFlagProps["size"]>, string> = {
  sm: "text-[8px]",
  md: "text-[9px]",
  lg: "text-[11px]",
};

const PALETTE = {
  red: "#C93B3F",
  crimson: "#C93B48",
  maroon: "#7E223D",
  navy: "#233E7D",
  royalBlue: "#284A8C",
  cobalt: "#274D8E",
  green: "#2B7A54",
  teal: "#237A65",
  gold: "#E3B63B",
  white: "#F7F8FA",
  charcoal: "#23272F",
};

function renderMiniUnionJack() {
  return (
    <g>
      <rect x="0" y="0" width="11" height="8" fill={PALETTE.navy} />
      <path d="M0 0 L11 8 M11 0 L0 8" stroke={PALETTE.white} strokeWidth="1.6" />
      <path d="M0 0 L11 8 M11 0 L0 8" stroke={PALETTE.red} strokeWidth="0.7" />
      <path d="M5.5 0 V8 M0 4 H11" stroke={PALETTE.white} strokeWidth="2.4" />
      <path d="M5.5 0 V8 M0 4 H11" stroke={PALETTE.red} strokeWidth="1.2" />
    </g>
  );
}

function renderFlagBody(code: string): React.ReactNode | null {
  switch (code) {
    case "TW":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.red} />
          <rect width="12" height="8.5" fill={PALETTE.navy} />
          <circle cx="6" cy="4.25" r="2.2" fill={PALETTE.white} />
          <circle cx="6" cy="4.25" r="1.45" fill={PALETTE.navy} />
          <circle cx="6" cy="4.25" r="1.15" fill={PALETTE.white} />
        </>
      );

    case "JP":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.white} />
          <circle cx="12" cy="8" r="4.4" fill={PALETTE.crimson} />
        </>
      );

    case "KR":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.white} />
          <circle cx="12" cy="8" r="3.6" fill={PALETTE.royalBlue} />
          <path d="M8.4 8 A3.6 3.6 0 0 1 15.6 8 A1.8 1.8 0 0 1 12 8 A1.8 1.8 0 0 0 8.4 8 Z" fill={PALETTE.red} />
          <g stroke={PALETTE.charcoal} strokeWidth="0.75" strokeLinecap="butt">
            <path d="M4.2 3.2 L6.5 1.8 M4.8 4.1 L7.1 2.7 M5.4 5 L7.7 3.6" />
            <path d="M16.3 1.8 L18.6 3.2 M16.9 2.7 L19.2 4.1 M17.5 3.6 L19.8 5" />
            <path d="M4.2 12.8 L6.5 14.2 M4.8 11.9 L7.1 13.3 M5.4 11 L7.7 12.4" />
            <path d="M16.3 14.2 L18.6 12.8 M16.9 13.3 L19.2 11.9 M17.5 12.4 L19.8 11" />
          </g>
        </>
      );

    case "HK":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.red} />
          <g fill={PALETTE.white} transform="translate(12,8)">
            <ellipse cx="0" cy="-2.5" rx="1.1" ry="2.2" />
            <ellipse cx="0" cy="-2.5" rx="1.1" ry="2.2" transform="rotate(72)" />
            <ellipse cx="0" cy="-2.5" rx="1.1" ry="2.2" transform="rotate(144)" />
            <ellipse cx="0" cy="-2.5" rx="1.1" ry="2.2" transform="rotate(216)" />
            <ellipse cx="0" cy="-2.5" rx="1.1" ry="2.2" transform="rotate(288)" />
            <circle cx="0" cy="0" r="1.1" fill={PALETTE.red} />
          </g>
        </>
      );

    case "MO":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.teal} />
          <g fill={PALETTE.gold}>
            <circle cx="12" cy="3.2" r="0.75" />
            <circle cx="9.2" cy="4.2" r="0.55" />
            <circle cx="14.8" cy="4.2" r="0.55" />
            <circle cx="7.4" cy="5.9" r="0.55" />
            <circle cx="16.6" cy="5.9" r="0.55" />
          </g>
          <path d="M12 6.2 C10.4 7.8 10.4 9.8 12 10.8 C13.6 9.8 13.6 7.8 12 6.2 Z" fill={PALETTE.white} />
          <path d="M8.6 8.2 C9.6 10.3 10.9 11 12 11 C13.1 11 14.4 10.3 15.4 8.2 C13.7 8.8 12.8 9.6 12 10.6 C11.2 9.6 10.3 8.8 8.6 8.2 Z" fill={PALETTE.white} />
          <rect x="8.8" y="11.8" width="6.4" height="0.9" rx="0.45" fill={PALETTE.white} />
        </>
      );

    case "CN":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.red} />
          <polygon points="4.8,2.1 5.4,3.9 7.3,3.9 5.8,5 6.4,6.8 4.8,5.7 3.2,6.8 3.8,5 2.3,3.9 4.2,3.9" fill={PALETTE.gold} />
          <g fill={PALETTE.gold}>
            <circle cx="8.6" cy="2.3" r="0.65" />
            <circle cx="9.8" cy="3.8" r="0.65" />
            <circle cx="9.8" cy="5.8" r="0.65" />
            <circle cx="8.5" cy="7.3" r="0.65" />
          </g>
        </>
      );

    case "SG":
      return (
        <>
          <rect width="24" height="8" fill={PALETTE.red} />
          <rect y="8" width="24" height="8" fill={PALETTE.white} />
          <circle cx="5.2" cy="4" r="2.3" fill={PALETTE.white} />
          <circle cx="6.1" cy="4" r="2" fill={PALETTE.red} />
          <g fill={PALETTE.white}>
            <circle cx="7.4" cy="2.5" r="0.5" />
            <circle cx="8.8" cy="3.5" r="0.5" />
            <circle cx="8.3" cy="5.1" r="0.5" />
            <circle cx="6.5" cy="5.1" r="0.5" />
            <circle cx="6" cy="3.5" r="0.5" />
          </g>
        </>
      );

    case "TH":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.red} />
          <rect y="2.67" width="24" height="10.66" fill={PALETTE.white} />
          <rect y="5.33" width="24" height="5.34" fill={PALETTE.navy} />
        </>
      );

    case "VN":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.red} />
          <polygon
            points="12,3.6 13.1,6.9 16.5,6.9 13.8,8.9 14.8,12.2 12,10.2 9.2,12.2 10.2,8.9 7.5,6.9 10.9,6.9"
            fill={PALETTE.gold}
          />
        </>
      );

    case "MY":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.white} />
          <rect y="0" width="24" height="2.3" fill={PALETTE.red} />
          <rect y="4.57" width="24" height="2.3" fill={PALETTE.red} />
          <rect y="9.14" width="24" height="2.3" fill={PALETTE.red} />
          <rect y="13.71" width="24" height="2.3" fill={PALETTE.red} />
          <rect width="12" height="9.14" fill={PALETTE.navy} />
          <circle cx="5.2" cy="4.57" r="2.3" fill={PALETTE.gold} />
          <circle cx="6" cy="4.57" r="1.95" fill={PALETTE.navy} />
          <polygon points="8.3,3.1 8.7,4.1 9.8,4.1 8.9,4.8 9.2,5.9 8.3,5.2 7.4,5.9 7.7,4.8 6.8,4.1 7.9,4.1" fill={PALETTE.gold} />
        </>
      );

    case "ID":
      return (
        <>
          <rect width="24" height="8" fill={PALETTE.red} />
          <rect y="8" width="24" height="8" fill={PALETTE.white} />
        </>
      );

    case "PH":
      return (
        <>
          <rect width="24" height="8" fill={PALETTE.royalBlue} />
          <rect y="8" width="24" height="8" fill={PALETTE.red} />
          <polygon points="0,0 11,8 0,16" fill={PALETTE.white} />
          <circle cx="4" cy="8" r="1.7" fill={PALETTE.gold} />
          <circle cx="1.8" cy="3" r="0.6" fill={PALETTE.gold} />
          <circle cx="1.8" cy="13" r="0.6" fill={PALETTE.gold} />
          <circle cx="8.3" cy="8" r="0.6" fill={PALETTE.gold} />
        </>
      );

    case "KH":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.cobalt} />
          <rect y="4" width="24" height="8" fill={PALETTE.red} />
          <path d="M8 10.6 H16 V9.4 H15 V7.8 L14 6.8 L13 7.8 V6.6 L12 5.4 L11 6.6 V7.8 L10 6.8 L9 7.8 V9.4 H8 Z" fill={PALETTE.white} />
        </>
      );

    case "CH":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.red} />
          <rect x="10.4" y="3.2" width="3.2" height="9.6" fill={PALETTE.white} />
          <rect x="7.2" y="6.4" width="9.6" height="3.2" fill={PALETTE.white} />
        </>
      );

    case "AE":
      return (
        <>
          <rect width="24" height="5.33" fill={PALETTE.green} />
          <rect y="5.33" width="24" height="5.34" fill={PALETTE.white} />
          <rect y="10.67" width="24" height="5.33" fill={PALETTE.charcoal} />
          <rect width="6" height="16" fill={PALETTE.red} />
        </>
      );

    case "QA":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.maroon} />
          <polygon
            points="0,0 7.2,0 5.8,1.6 7.2,3.2 5.8,4.8 7.2,6.4 5.8,8 7.2,9.6 5.8,11.2 7.2,12.8 5.8,14.4 7.2,16 0,16"
            fill={PALETTE.white}
          />
        </>
      );

    case "TR":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.red} />
          <circle cx="9.5" cy="8" r="3.7" fill={PALETTE.white} />
          <circle cx="10.6" cy="8" r="2.95" fill={PALETTE.red} />
          <polygon points="14.6,6.1 15.1,7.4 16.5,7.4 15.4,8.2 15.8,9.5 14.6,8.7 13.4,9.5 13.8,8.2 12.7,7.4 14.1,7.4" fill={PALETTE.white} />
        </>
      );

    case "GB":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.navy} />
          <path d="M0 0 L24 16 M24 0 L0 16" stroke={PALETTE.white} strokeWidth="3.2" />
          <path d="M0 0 L24 16 M24 0 L0 16" stroke={PALETTE.red} strokeWidth="1.4" />
          <path d="M12 0 V16 M0 8 H24" stroke={PALETTE.white} strokeWidth="4.6" />
          <path d="M12 0 V16 M0 8 H24" stroke={PALETTE.red} strokeWidth="2.6" />
        </>
      );

    case "FR":
      return (
        <>
          <rect x="0" width="8" height="16" fill={PALETTE.royalBlue} />
          <rect x="8" width="8" height="16" fill={PALETTE.white} />
          <rect x="16" width="8" height="16" fill={PALETTE.red} />
        </>
      );

    case "DE":
      return (
        <>
          <rect width="24" height="5.33" fill={PALETTE.charcoal} />
          <rect y="5.33" width="24" height="5.34" fill={PALETTE.red} />
          <rect y="10.67" width="24" height="5.33" fill={PALETTE.gold} />
        </>
      );

    case "NL":
      return (
        <>
          <rect width="24" height="5.33" fill={PALETTE.red} />
          <rect y="5.33" width="24" height="5.34" fill={PALETTE.white} />
          <rect y="10.67" width="24" height="5.33" fill={PALETTE.royalBlue} />
        </>
      );

    case "IT":
      return (
        <>
          <rect x="0" width="8" height="16" fill={PALETTE.green} />
          <rect x="8" width="8" height="16" fill={PALETTE.white} />
          <rect x="16" width="8" height="16" fill={PALETTE.red} />
        </>
      );

    case "ES":
      return (
        <>
          <rect width="24" height="4" fill={PALETTE.red} />
          <rect y="4" width="24" height="8" fill={PALETTE.gold} />
          <rect y="12" width="24" height="4" fill={PALETTE.red} />
          <rect x="5.8" y="6" width="2.4" height="4" rx="0.9" fill={PALETTE.red} />
          <rect x="6.4" y="5.4" width="1.2" height="0.8" rx="0.3" fill={PALETTE.charcoal} />
        </>
      );

    case "AT":
      return (
        <>
          <rect width="24" height="5.33" fill={PALETTE.red} />
          <rect y="5.33" width="24" height="5.34" fill={PALETTE.white} />
          <rect y="10.67" width="24" height="5.33" fill={PALETTE.red} />
        </>
      );

    case "CZ":
      return (
        <>
          <rect width="24" height="8" fill={PALETTE.white} />
          <rect y="8" width="24" height="8" fill={PALETTE.red} />
          <polygon points="0,0 11.5,8 0,16" fill={PALETTE.cobalt} />
        </>
      );

    case "US":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.white} />
          <rect y="0" width="24" height="1.35" fill={PALETTE.red} />
          <rect y="2.45" width="24" height="1.35" fill={PALETTE.red} />
          <rect y="4.9" width="24" height="1.35" fill={PALETTE.red} />
          <rect y="7.35" width="24" height="1.35" fill={PALETTE.red} />
          <rect y="9.8" width="24" height="1.35" fill={PALETTE.red} />
          <rect y="12.25" width="24" height="1.35" fill={PALETTE.red} />
          <rect y="14.65" width="24" height="1.35" fill={PALETTE.red} />
          <rect width="10.5" height="8.7" fill={PALETTE.navy} />
          <g fill={PALETTE.white}>
            <circle cx="2" cy="1.8" r="0.45" />
            <circle cx="5.2" cy="1.8" r="0.45" />
            <circle cx="8.4" cy="1.8" r="0.45" />
            <circle cx="3.6" cy="4.3" r="0.45" />
            <circle cx="6.8" cy="4.3" r="0.45" />
            <circle cx="2" cy="6.8" r="0.45" />
            <circle cx="5.2" cy="6.8" r="0.45" />
            <circle cx="8.4" cy="6.8" r="0.45" />
          </g>
        </>
      );

    case "CA":
      return (
        <>
          <rect x="0" width="5.5" height="16" fill={PALETTE.red} />
          <rect x="5.5" width="13" height="16" fill={PALETTE.white} />
          <rect x="18.5" width="5.5" height="16" fill={PALETTE.red} />
          <polygon
            points="12,3.4 13,5.5 14.8,5.1 14,7.1 15.8,7.9 14.3,9.1 14.7,10.3 12.5,10 12.5,12.6 11.5,12.6 11.5,10 9.3,10.3 9.7,9.1 8.2,7.9 10,7.1 9.2,5.1 11,5.5"
            fill={PALETTE.red}
          />
        </>
      );

    case "AU":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.navy} />
          {renderMiniUnionJack()}
          <circle cx="5.5" cy="12" r="1.3" fill={PALETTE.white} />
          <g fill={PALETTE.white}>
            <circle cx="17.5" cy="3.2" r="0.75" />
            <circle cx="14.5" cy="6.8" r="0.7" />
            <circle cx="20.5" cy="6.4" r="0.7" />
            <circle cx="17.5" cy="12.5" r="0.85" />
            <circle cx="18.9" cy="8.9" r="0.45" />
          </g>
        </>
      );

    case "NZ":
      return (
        <>
          <rect width="24" height="16" fill={PALETTE.navy} />
          {renderMiniUnionJack()}
          <g>
            <circle cx="17.5" cy="3.3" r="1.05" fill={PALETTE.white} />
            <circle cx="17.5" cy="3.3" r="0.65" fill={PALETTE.red} />
            <circle cx="14.6" cy="7.1" r="0.95" fill={PALETTE.white} />
            <circle cx="14.6" cy="7.1" r="0.6" fill={PALETTE.red} />
            <circle cx="20.4" cy="6.5" r="0.95" fill={PALETTE.white} />
            <circle cx="20.4" cy="6.5" r="0.6" fill={PALETTE.red} />
            <circle cx="17.5" cy="12.6" r="1.15" fill={PALETTE.white} />
            <circle cx="17.5" cy="12.6" r="0.75" fill={PALETTE.red} />
          </g>
        </>
      );

    default:
      return null;
  }
}

/**
 * Renders a crisp, slightly desaturated inline SVG miniature country flag
 * with a clean Nordic Slate 2-letter ISO pill fallback (zero OS flag emojis).
 */
export const CountryFlag: React.FC<CountryFlagProps> = ({
  code,
  size = "md",
  className = "",
}) => {
  const normalized = (code || "").trim().toUpperCase();
  const displayCode = normalized.slice(0, 2) || "--";
  const flagBody = renderFlagBody(normalized);
  const sizeClass = SIZE_CLASSES[size];

  if (!flagBody) {
    return (
      <span
        role="img"
        aria-label={displayCode}
        className={`inline-flex items-center justify-center rounded-[3px] bg-black/[0.06] dark:bg-white/[0.10] text-[#4C5563] dark:text-[#C4CBD6] border border-black/[0.08] dark:border-white/[0.12] font-mono font-bold leading-none tracking-wider shrink-0 select-none ${sizeClass} ${PILL_TEXT_CLASSES[size]} ${className}`}
      >
        {displayCode}
      </span>
    );
  }

  return (
    <span
      role="img"
      aria-label={normalized}
      className={`inline-flex items-center justify-center rounded-[3px] overflow-hidden ring-1 ring-inset ring-black/10 dark:ring-white/15 shrink-0 select-none ${sizeClass} ${className}`}
    >
      <svg
        viewBox="0 0 24 16"
        className="w-full h-full block"
        aria-hidden="true"
        focusable="false"
      >
        {flagBody}
      </svg>
    </span>
  );
};

export default CountryFlag;
