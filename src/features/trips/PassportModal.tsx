import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRightLeft,
  BookMarked,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  PlaneLanding,
  PlaneTakeoff,
  Stamp,
  X,
} from "lucide-react";
import { Language, Trip } from "../../types";
import { useTranslation } from "../../shared/contexts/LocalizationContext";
import { InfoTip } from "../../shared/components/InfoTip";
import { CountryFlag } from "../../shared/components/CountryFlag";
import {
  extractPassportStamps,
  getManuallyStampedIds,
  markStampAsStamped,
  PassportStamp,
} from "./services/passportStampService";

export interface PassportModalProps {
  isOpen: boolean;
  onClose: () => void;
  trips: Trip[];
  language: Language;
  onSelectTrip?: (tripId: string) => void;
  onStampsChange?: () => void;
  /** Optional reference date for deterministic stamp status evaluation in tests. */
  now?: Date;
}

type StampFilter = "all" | "ready" | "stamped" | "scheduled";

const STAMPS_PER_PAGE = 6;
const STAMP_ANIMATION_DURATION_MS = 650;

interface InkStyleTokens {
  text: string;
  border: string;
  innerBorder: string;
  surface: string;
  badgeBg: string;
  canvasLight: string;
  canvasDark: string;
}

const INK_STYLES: Record<string, InkStyleTokens> = {
  blue: {
    text: "text-ns-blue",
    border: "border-ns-blue/65",
    innerBorder: "border-ns-blue/40",
    surface: "bg-ns-blue/[0.04] dark:bg-ns-blue/[0.08]",
    badgeBg: "bg-ns-blue/12 text-ns-blue border-ns-blue/25",
    canvasLight: "#3B6B9B",
    canvasDark: "#6A98C6",
  },
  green: {
    text: "text-ns-green",
    border: "border-ns-green/65",
    innerBorder: "border-ns-green/40",
    surface: "bg-ns-green/[0.04] dark:bg-ns-green/[0.08]",
    badgeBg: "bg-ns-green/12 text-ns-green border-ns-green/25",
    canvasLight: "#4A7C64",
    canvasDark: "#6FA38A",
  },
  red: {
    text: "text-ns-red",
    border: "border-ns-red/65",
    innerBorder: "border-ns-red/40",
    surface: "bg-ns-red/[0.04] dark:bg-ns-red/[0.08]",
    badgeBg: "bg-ns-red/12 text-ns-red border-ns-red/25",
    canvasLight: "#B25052",
    canvasDark: "#CF7678",
  },
  indigo: {
    text: "text-ns-indigo",
    border: "border-ns-indigo/65",
    innerBorder: "border-ns-indigo/40",
    surface: "bg-ns-indigo/[0.04] dark:bg-ns-indigo/[0.08]",
    badgeBg: "bg-ns-indigo/12 text-ns-indigo border-ns-indigo/25",
    canvasLight: "#626596",
    canvasDark: "#8B8EC0",
  },
};

const STAMP_KEYFRAMES_CSS = `
@keyframes passport-stamp-slam {
  0% {
    opacity: 0.25;
    transform: scale(1.55) translateY(-10px) rotate(var(--stamp-tilt-start, -9deg));
  }
  62% {
    opacity: 1;
    transform: scale(0.96) translateY(0) rotate(var(--stamp-rot, 0deg));
  }
  100% {
    opacity: 1;
    transform: scale(1) translateY(0) rotate(var(--stamp-rot, 0deg));
  }
}
@keyframes passport-ink-ripple {
  0% {
    opacity: 0.55;
    transform: scale(0.88);
  }
  100% {
    opacity: 0;
    transform: scale(1.16);
  }
}
.passport-stamp-slam {
  animation: passport-stamp-slam 420ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.passport-ink-ripple {
  animation: passport-ink-ripple 480ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
@media (prefers-reduced-motion: reduce) {
  .passport-stamp-slam,
  .passport-ink-ripple {
    animation: none !important;
  }
}
`;

function getInkTokens(tone: string): InkStyleTokens {
  const normalized = tone.replace(/^ns-/, "");
  return INK_STYLES[normalized] ?? INK_STYLES.blue;
}

function getShapeRadiusClass(shape: PassportStamp["shape"]): {
  outer: string;
  inner: string;
} {
  switch (shape) {
    case "oval":
      return { outer: "rounded-[28px]", inner: "rounded-[22px]" };
    case "round":
      return { outer: "rounded-[24px]", inner: "rounded-[18px]" };
    case "oct":
      return { outer: "rounded-lg", inner: "rounded-md" };
    case "rect":
    default:
      return { outer: "rounded-xl", inner: "rounded-lg" };
  }
}

function readIsDarkTheme(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

function readReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function traceShapePath(
  ctx: CanvasRenderingContext2D,
  shape: PassportStamp["shape"],
  x: number,
  y: number,
  w: number,
  h: number
): void {
  ctx.beginPath();
  if (shape === "oct") {
    const cut = Math.min(w, h) * 0.14;
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + cut);
    ctx.lineTo(x + w, y + h - cut);
    ctx.lineTo(x + w - cut, y + h);
    ctx.lineTo(x + cut, y + h);
    ctx.lineTo(x, y + h - cut);
    ctx.lineTo(x, y + cut);
    ctx.closePath();
    return;
  }

  const radius =
    shape === "oval"
      ? Math.min(w, h) * 0.34
      : shape === "round"
        ? Math.min(w, h) * 0.26
        : 14;

  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, radius);
  } else {
    ctx.rect(x, y, w, h);
  }
}

export const PassportModal: React.FC<PassportModalProps> = ({
  isOpen,
  onClose,
  trips,
  language,
  onSelectTrip,
  onStampsChange,
  now,
}) => {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<StampFilter>("all");
  const [currentPage, setCurrentPage] = useState(0);
  const [exportSaved, setExportSaved] = useState(false);
  const [stampedIds, setStampedIds] = useState<Set<string>>(() =>
    getManuallyStampedIds()
  );
  const [justStampedId, setJustStampedId] = useState<string | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] =
    useState<boolean>(readReducedMotion);

  const exportTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stampAnimTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync manually stamped IDs from localStorage whenever the modal opens
  useEffect(() => {
    if (isOpen) {
      setStampedIds(getManuallyStampedIds());
      setJustStampedId(null);
    }
  }, [isOpen]);

  const stamps = useMemo(
    () => extractPassportStamps(trips, now, stampedIds),
    [trips, now, stampedIds]
  );

  const { stampedCount, readyCount, scheduledCount, stampedCountriesCount } =
    useMemo(() => {
      let stamped = 0;
      let ready = 0;
      let scheduled = 0;
      const countrySet = new Set<string>();
      for (const stamp of stamps) {
        if (stamp.status === "stamped") {
          stamped += 1;
          if (stamp.countryCode && stamp.countryCode !== "XX") {
            countrySet.add(stamp.countryCode);
          }
        } else if (stamp.status === "ready") {
          ready += 1;
        } else {
          scheduled += 1;
        }
      }
      return {
        stampedCount: stamped,
        readyCount: ready,
        scheduledCount: scheduled,
        stampedCountriesCount: countrySet.size,
      };
    }, [stamps]);

  const filteredStamps = useMemo(() => {
    if (filter === "ready") {
      return stamps.filter((s) => s.status === "ready");
    }
    if (filter === "stamped") {
      return stamps.filter((s) => s.status === "stamped");
    }
    if (filter === "scheduled") {
      return stamps.filter((s) => s.status === "scheduled");
    }
    return stamps;
  }, [stamps, filter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredStamps.length / STAMPS_PER_PAGE)
  );
  const safePage = Math.min(currentPage, totalPages - 1);

  const pageStamps = useMemo(() => {
    const start = safePage * STAMPS_PER_PAGE;
    return filteredStamps.slice(start, start + STAMPS_PER_PAGE);
  }, [filteredStamps, safePage]);

  // Reset pagination when filter changes or modal opens
  useEffect(() => {
    setCurrentPage(0);
  }, [filter, isOpen]);

  // Watch prefers-reduced-motion
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handleChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };
    setPrefersReducedMotion(mql.matches);
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", handleChange);
      return () => mql.removeEventListener("change", handleChange);
    }
    return undefined;
  }, []);

  // Escape key & scroll lock while open
  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return undefined;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      if (exportTimerRef.current) {
        clearTimeout(exportTimerRef.current);
      }
      if (stampAnimTimerRef.current) {
        clearTimeout(stampAnimTimerRef.current);
      }
    };
  }, []);

  const getKindLabel = useCallback(
    (kind: PassportStamp["kind"]): string => {
      switch (kind) {
        case "departure":
          return t("passportKindDeparture");
        case "transit":
          return t("passportKindTransit");
        case "arrival":
        default:
          return t("passportKindArrival");
      }
    },
    [t]
  );

  const handleStampClick = useCallback(
    (stamp: PassportStamp) => {
      if (stamp.status === "ready") {
        const updated = markStampAsStamped(stamp.id);
        setStampedIds(updated);
        onStampsChange?.();
        if (!prefersReducedMotion) {
          setJustStampedId(stamp.id);
          if (stampAnimTimerRef.current) {
            clearTimeout(stampAnimTimerRef.current);
          }
          stampAnimTimerRef.current = setTimeout(() => {
            setJustStampedId(null);
          }, STAMP_ANIMATION_DURATION_MS);
        }
        return;
      }

      onSelectTrip?.(stamp.tripId);
      onClose();
    },
    [onSelectTrip, onClose, onStampsChange, prefersReducedMotion]
  );

  const handleExportPagePng = useCallback(() => {
    if (typeof document === "undefined" || pageStamps.length === 0) return;

    const isDark = readIsDarkTheme();
    const canvas = document.createElement("canvas");
    const width = 1200;
    const height = 960;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bg = isDark ? "#0B0D11" : "#F5F6F8";
    const paper = isDark ? "#14171F" : "#FFFFFF";
    const border = isDark ? "rgba(255,255,255,0.12)" : "rgba(26,29,35,0.10)";
    const dotColor = isDark
      ? "rgba(255,255,255,0.05)"
      : "rgba(26,29,35,0.045)";
    const ink = isDark ? "#ECEFF4" : "#1A1D23";
    const muted = isDark ? "#8B93A1" : "#68707D";
    const amber = isDark ? "#CFA06E" : "#B57B45";

    // Canvas backdrop
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Paper sheet
    const pad = 44;
    const sheetW = width - pad * 2;
    const sheetH = height - pad * 2;
    ctx.fillStyle = paper;
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(pad, pad, sheetW, sheetH, 32);
    } else {
      ctx.rect(pad, pad, sheetW, sheetH);
    }
    ctx.fill();
    ctx.stroke();

    // Subtle passport dot grid
    ctx.fillStyle = dotColor;
    for (let gx = pad + 28; gx < width - pad - 20; gx += 28) {
      for (let gy = pad + 112; gy < height - pad - 64; gy += 28) {
        ctx.beginPath();
        ctx.arc(gx, gy, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Header
    ctx.fillStyle = ink;
    ctx.font =
      '800 32px -apple-system, BlinkMacSystemFont, "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(t("passportTitle"), pad + 40, pad + 34);

    const summaryText = `${t("passportStampedCount").replace(
      "{count}",
      String(stampedCount)
    )} · ${t("passportCountriesCount").replace(
      "{count}",
      String(stampedCountriesCount)
    )}`;
    ctx.fillStyle = muted;
    ctx.font =
      '600 18px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = "right";
    ctx.fillText(summaryText, width - pad - 40, pad + 44);

    // Divider line
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad + 40, pad + 94);
    ctx.lineTo(width - pad - 40, pad + 94);
    ctx.stroke();

    // Stamps 3x2 grid
    const cols = 3;
    const rows = 2;
    const gridX = pad + 44;
    const gridY = pad + 124;
    const gridW = sheetW - 88;
    const gridH = sheetH - 210;
    const gapX = 28;
    const gapY = 28;
    const cellW = (gridW - gapX * (cols - 1)) / cols;
    const cellH = (gridH - gapY * (rows - 1)) / rows;

    pageStamps.forEach((stamp, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const cx = gridX + col * (cellW + gapX) + cellW / 2;
      const cy = gridY + row * (cellH + gapY) + cellH / 2;

      const tokens = getInkTokens(stamp.inkTone);
      const stampColor =
        stamp.status === "stamped"
          ? isDark
            ? tokens.canvasDark
            : tokens.canvasLight
          : stamp.status === "ready"
            ? amber
            : muted;

      ctx.save();
      ctx.translate(cx, cy);
      if (stamp.status === "stamped" && stamp.rotationDeg) {
        ctx.rotate((stamp.rotationDeg * Math.PI) / 180);
      }

      const sw = cellW - 10;
      const sh = cellH - 10;
      const sx = -sw / 2;
      const sy = -sh / 2;

      ctx.globalAlpha =
        stamp.status === "stamped" ? 1 : stamp.status === "ready" ? 0.9 : 0.65;

      // Outer border
      ctx.strokeStyle = stampColor;
      ctx.lineWidth = stamp.status === "stamped" ? 3 : 2;
      ctx.setLineDash(stamp.status === "stamped" ? [] : [8, 6]);
      traceShapePath(ctx, stamp.shape, sx, sy, sw, sh);
      ctx.stroke();

      // Inner double border for stamped entries
      if (stamp.status === "stamped") {
        ctx.lineWidth = 1.25;
        ctx.globalAlpha = 0.65;
        traceShapePath(ctx, stamp.shape, sx + 7, sy + 7, sw - 14, sh - 14);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.setLineDash([]);

      // Country label
      const countryName =
        language === "zh" ? stamp.countryNameZh : stamp.countryNameEn;
      ctx.fillStyle = stampColor;
      ctx.font =
        '700 15px -apple-system, BlinkMacSystemFont, "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        `${stamp.countryCode} · ${countryName}`,
        0,
        sy + 34,
        sw - 36
      );

      // Kind / Ready / Scheduled tag
      const statusTag =
        stamp.status === "stamped"
          ? getKindLabel(stamp.kind)
          : stamp.status === "ready"
            ? t("passportTapToStamp")
            : t("passportScheduledUnlock").replace(
                "{date}",
                stamp.unlockDate || stamp.date
              );
      ctx.font =
        '700 12px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(statusTag, 0, sy + 60, sw - 36);

      // Airport IATA code
      ctx.font =
        '800 48px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(stamp.airportCode, 0, sy + sh * 0.52, sw - 36);

      // Date & flight number
      const dateDisplay = stamp.endDate
        ? `${stamp.date} – ${stamp.endDate}`
        : stamp.date;
      ctx.font =
        '700 15px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
      const meta = stamp.flightNumber
        ? `${dateDisplay}  ·  ${stamp.flightNumber}`
        : dateDisplay;
      ctx.fillText(meta, 0, sy + sh - 52, sw - 36);

      // Trip name
      ctx.fillStyle = muted;
      ctx.font =
        '600 13px -apple-system, BlinkMacSystemFont, "Plus Jakarta Sans", sans-serif';
      ctx.fillText(stamp.tripName, 0, sy + sh - 26, sw - 40);

      ctx.restore();
    });

    // Footer page number
    const pageNum = String(safePage + 1).padStart(2, "0");
    const pageTotal = String(totalPages).padStart(2, "0");
    ctx.fillStyle = muted;
    ctx.font =
      '700 16px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(
      t("passportPageLabel")
        .replace("{current}", pageNum)
        .replace("{total}", pageTotal),
      width / 2,
      height - pad - 24
    );

    const dataUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.download = `gotravel-passport-page-${pageNum}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setExportSaved(true);
    if (exportTimerRef.current) clearTimeout(exportTimerRef.current);
    exportTimerRef.current = setTimeout(() => {
      setExportSaved(false);
    }, 2000);
  }, [
    pageStamps,
    t,
    stampedCount,
    stampedCountriesCount,
    language,
    getKindLabel,
    safePage,
    totalPages,
  ]);

  if (!isOpen || typeof document === "undefined") {
    return null;
  }

  const formattedCurrent = String(safePage + 1).padStart(2, "0");
  const formattedTotal = String(totalPages).padStart(2, "0");

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("passportTitle")}
      data-testid="passport-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-[9999] bg-[#F5F6F8]/90 dark:bg-[#0B0D11]/88 backdrop-blur-2xl flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <style>{STAMP_KEYFRAMES_CSS}</style>
      <div
        className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-[28px] bg-white/95 dark:bg-[#14171F]/95 border border-black/[0.08] dark:border-white/[0.12] shadow-ios-xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-7 py-4 sm:py-5 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-3.5 shrink-0">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-ns-blue/12 text-ns-blue flex items-center justify-center shrink-0">
                <BookMarked size={18} />
              </div>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-[#1A1D23] dark:text-[#ECEFF4] truncate">
                {t("passportTitle")}
              </h2>
              <InfoTip
                text={t("passportInfoTip")}
                align="left"
                ariaLabel={t("passportTitle")}
                testId="passport-infotip"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="passport-export-png-btn"
                onClick={handleExportPagePng}
                disabled={pageStamps.length === 0}
                aria-label={t("passportExportPng")}
                title={t("passportExportPng")}
                className="h-9 w-9 sm:w-auto sm:px-3.5 rounded-2xl bg-white dark:bg-white/[0.06] hover:bg-[#F0F2F5] dark:hover:bg-white/[0.12] disabled:opacity-40 disabled:cursor-not-allowed border border-black/[0.08] dark:border-white/[0.10] text-[#1A1D23] dark:text-[#ECEFF4] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer"
              >
                {exportSaved ? (
                  <Check size={14} className="text-ns-green shrink-0" />
                ) : (
                  <Download size={14} className="text-ns-blue shrink-0" />
                )}
                <span className="hidden sm:inline">
                  {exportSaved
                    ? t("passportExportSuccess")
                    : t("passportExportPng")}
                </span>
              </button>

              <button
                type="button"
                data-testid="passport-close-btn"
                onClick={onClose}
                aria-label={t("passportClose")}
                title={t("passportClose")}
                className="h-9 w-9 rounded-2xl bg-[#F0F2F5] dark:bg-[#1B1F2A] hover:bg-black/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.06] dark:border-white/[0.10] text-[#68707D] dark:text-[#8B93A1] hover:text-[#1A1D23] dark:hover:text-[#ECEFF4] inline-flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Summary Pills & Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                data-testid="passport-summary-stamped"
                className="h-7 px-3 rounded-full bg-ns-blue/10 text-ns-blue border border-ns-blue/20 text-xs font-bold inline-flex items-center whitespace-nowrap shrink-0 tabular-nums"
              >
                {t("passportStampedCount").replace(
                  "{count}",
                  String(stampedCount)
                )}
              </span>
              {readyCount > 0 && (
                <span
                  data-testid="passport-summary-ready"
                  className="h-7 px-3 rounded-full bg-ns-amber/12 text-ns-amber border border-ns-amber/25 text-xs font-bold inline-flex items-center whitespace-nowrap shrink-0 tabular-nums"
                >
                  {t("passportReadyCount").replace(
                    "{count}",
                    String(readyCount)
                  )}
                </span>
              )}
              <span
                data-testid="passport-summary-countries"
                className="h-7 px-3 rounded-full bg-ns-green/10 text-ns-green border border-ns-green/20 text-xs font-bold inline-flex items-center whitespace-nowrap shrink-0 tabular-nums"
              >
                {t("passportCountriesCount").replace(
                  "{count}",
                  String(stampedCountriesCount)
                )}
              </span>
            </div>

            <div
              role="tablist"
              aria-label={t("passportTitle")}
              className="flex flex-nowrap items-center gap-1 p-1 rounded-2xl bg-[#F0F2F5] dark:bg-[#1B1F2A] border border-black/[0.05] dark:border-white/[0.08] overflow-x-auto no-scrollbar max-w-full"
            >
              {(
                [
                  {
                    id: "all",
                    label: t("passportFilterAll"),
                    count: stamps.length,
                  },
                  {
                    id: "ready",
                    label: t("passportFilterReady"),
                    count: readyCount,
                  },
                  {
                    id: "stamped",
                    label: t("passportFilterStamped"),
                    count: stampedCount,
                  },
                  {
                    id: "scheduled",
                    label: t("passportFilterScheduled"),
                    count: scheduledCount,
                  },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`passport-filter-${tab.id}`}
                    onClick={() => setFilter(tab.id)}
                    className={`h-7 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      active
                        ? "bg-white dark:bg-white/[0.16] text-[#1A1D23] dark:text-[#ECEFF4] shadow-sm"
                        : "text-[#68707D] dark:text-[#8B93A1] hover:text-[#1A1D23] dark:hover:text-[#ECEFF4]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="text-[10px] font-mono tabular-nums opacity-75">
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Paginated Passport Paper Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#F5F6F8]/70 dark:bg-[#0B0D11]/55">
          {stamps.length === 0 ? (
            <div
              data-testid="passport-empty-state"
              className="py-16 px-6 text-center flex flex-col items-center justify-center rounded-3xl bg-white dark:bg-[#14171F] border border-black/[0.06] dark:border-white/[0.08]"
            >
              <div className="w-14 h-14 rounded-2xl bg-ns-blue/10 text-ns-blue flex items-center justify-center mb-4">
                <BookMarked size={26} />
              </div>
              <h3 className="text-base font-extrabold text-[#1A1D23] dark:text-[#ECEFF4] mb-1.5">
                {t("passportEmptyTitle")}
              </h3>
              <p className="text-xs font-medium text-[#68707D] dark:text-[#8B93A1] max-w-xs leading-relaxed">
                {t("passportEmptyDesc")}
              </p>
            </div>
          ) : filteredStamps.length === 0 ? (
            <div
              data-testid="passport-filter-empty"
              className="py-14 px-6 text-center flex flex-col items-center justify-center rounded-3xl bg-white dark:bg-[#14171F] border border-black/[0.06] dark:border-white/[0.08]"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#F0F2F5] dark:bg-[#1B1F2A] text-[#68707D] dark:text-[#8B93A1] flex items-center justify-center mb-3">
                <Clock size={22} />
              </div>
              <h3 className="text-sm font-extrabold text-[#1A1D23] dark:text-[#ECEFF4] mb-1">
                {t("passportFilterEmptyTitle")}
              </h3>
              <p className="text-xs font-medium text-[#68707D] dark:text-[#8B93A1]">
                {t("passportFilterEmptyDesc")}
              </p>
            </div>
          ) : (
            <div
              data-testid="passport-paper-page"
              className="relative rounded-3xl bg-[#FCFDFE] dark:bg-[#14171F] aviation-grid-bg border border-black/[0.08] dark:border-white/[0.10] p-4 sm:p-6 shadow-ios"
            >
              {/* Subtle Paper Micro-Header */}
              <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-dashed border-black/[0.08] dark:border-white/[0.10] text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[#68707D] dark:text-[#8B93A1]">
                <span>VISAS &amp; ENDORSEMENTS</span>
                <span className="tabular-nums">GO TRAVEL</span>
              </div>

              {/* 6-Stamp Page Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                {pageStamps.map((stamp) => {
                  const ink = getInkTokens(stamp.inkTone);
                  const shapeClasses = getShapeRadiusClass(stamp.shape);
                  const countryName =
                    language === "zh"
                      ? stamp.countryNameZh
                      : stamp.countryNameEn;
                  const kindLabel = getKindLabel(stamp.kind);
                  const isStamped = stamp.status === "stamped";
                  const isReady = stamp.status === "ready";
                  const isScheduled = stamp.status === "scheduled";
                  const isJustStamped =
                    isStamped && justStampedId === stamp.id && !prefersReducedMotion;

                  const frameStyle: React.CSSProperties | undefined = isStamped
                    ? isJustStamped
                      ? ({
                          "--stamp-rot": `${stamp.rotationDeg}deg`,
                          "--stamp-tilt-start": `${stamp.rotationDeg - 7}deg`,
                        } as React.CSSProperties)
                      : !prefersReducedMotion
                        ? { transform: `rotate(${stamp.rotationDeg}deg)` }
                        : undefined
                    : undefined;

                  const KindIcon =
                    stamp.kind === "departure"
                      ? PlaneTakeoff
                      : stamp.kind === "transit"
                        ? ArrowRightLeft
                        : PlaneLanding;

                  const scheduledLabel = t("passportScheduledUnlock").replace(
                    "{date}",
                    stamp.unlockDate || stamp.date
                  );

                  const frameStateClasses = isStamped
                    ? `border-2 ${ink.border} ${ink.surface} ${ink.text}`
                    : isReady
                      ? "border-2 border-dashed border-ns-amber/55 dark:border-ns-amber/50 bg-ns-amber/[0.05] dark:bg-ns-amber/[0.08] text-[#1A1D23] dark:text-[#ECEFF4] group-hover:border-ns-amber/85"
                      : "border-2 border-dashed border-black/[0.14] dark:border-white/[0.14] bg-[#F0F2F5]/65 dark:bg-[#1B1F2A]/55 text-[#68707D] dark:text-[#8B93A1] opacity-75 group-hover:opacity-95";

                  const innerStateClasses = isStamped
                    ? `border ${ink.innerBorder}`
                    : isReady
                      ? "border border-dashed border-ns-amber/30 dark:border-ns-amber/25"
                      : "border border-dashed border-black/[0.08] dark:border-white/[0.08]";

                  const dateDisplay = stamp.endDate
                    ? `${stamp.date} – ${stamp.endDate}`
                    : `${stamp.date}${stamp.time ? ` ${stamp.time}` : ""}`;

                  return (
                    <button
                      key={stamp.id}
                      type="button"
                      data-testid={`passport-stamp-${stamp.id}`}
                      data-stamped={isStamped ? "true" : "false"}
                      data-stamp-status={stamp.status}
                      data-stamp-kind={stamp.kind}
                      data-stamp-shape={stamp.shape}
                      title={
                        isReady
                          ? t("passportTapToStamp")
                          : isScheduled
                            ? scheduledLabel
                            : stamp.tripName
                      }
                      onClick={() => handleStampClick(stamp)}
                      className="group relative text-left transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-ns-blue/40 rounded-2xl"
                    >
                      {/* Subtle Nordic Slate ink ring ripple upon stamping */}
                      {isJustStamped && (
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-0 border-2 ${ink.border} ${shapeClasses.outer} passport-ink-ripple`}
                        />
                      )}

                      {/* Tilted visual stamp frame (isolated so button hover/active scale composes cleanly) */}
                      <div
                        style={frameStyle}
                        className={`h-full w-full p-1.5 transition-opacity duration-200 ${
                          shapeClasses.outer
                        } ${frameStateClasses} ${
                          isJustStamped ? "passport-stamp-slam" : ""
                        }`}
                      >
                        {/* Inner double border for stamped entries */}
                        <div
                          className={`h-full w-full p-3.5 flex flex-col justify-between gap-2.5 ${
                            shapeClasses.inner
                          } ${innerStateClasses}`}
                        >
                          {/* Top: Country Flag + Name + Status/Kind Badge */}
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <CountryFlag
                                code={stamp.countryCode}
                                size="sm"
                                className="shrink-0"
                              />
                              <span className="text-xs font-extrabold truncate">
                                {countryName}
                              </span>
                            </div>

                            {isStamped ? (
                              <span
                                className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${ink.badgeBg}`}
                              >
                                <KindIcon size={10} className="shrink-0" />
                                <span>{kindLabel}</span>
                              </span>
                            ) : isReady ? (
                              <span
                                data-testid={`stamp-action-${stamp.airportCode}`}
                                className="text-[10px] font-bold px-2.5 py-0.5 rounded-full border bg-ns-amber/15 text-ns-amber border-ns-amber/30 whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                              >
                                <Stamp size={11} className="shrink-0" />
                                <span>{t("passportTapToStamp")}</span>
                              </span>
                            ) : (
                              <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border bg-black/[0.05] dark:bg-white/[0.08] text-[#68707D] dark:text-[#8B93A1] border-black/[0.08] dark:border-white/[0.10] whitespace-nowrap shrink-0 inline-flex items-center gap-1 tabular-nums">
                                <Clock size={10} className="shrink-0" />
                                <span>{scheduledLabel}</span>
                              </span>
                            )}
                          </div>

                          {/* Center: Prominent Airport Code */}
                          <div className="flex items-baseline justify-between gap-2 py-1">
                            <span className="text-3xl font-mono font-black tracking-[0.12em] leading-none tabular-nums">
                              {stamp.airportCode}
                            </span>
                            {stamp.flightNumber && (
                              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md border border-current/25 whitespace-nowrap shrink-0 tabular-nums">
                                {stamp.flightNumber}
                              </span>
                            )}
                          </div>

                          {/* Bottom: Date/Range + Trip Name */}
                          <div className="pt-2 border-t border-dashed border-current/20 flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono font-bold tabular-nums whitespace-nowrap shrink-0">
                              {dateDisplay}
                            </span>
                            <span className="font-semibold truncate opacity-75">
                              {stamp.tripName}
                            </span>
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Pagination */}
        <div className="px-5 sm:px-7 py-3.5 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3 shrink-0 bg-white/80 dark:bg-[#14171F]/80">
          <button
            type="button"
            data-testid="passport-prev-page"
            disabled={safePage <= 0}
            onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
            className="h-9 px-3 rounded-xl border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-white/[0.05] hover:bg-[#F0F2F5] dark:hover:bg-white/[0.12] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-[#1A1D23] dark:text-[#ECEFF4] inline-flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer"
          >
            <ChevronLeft size={14} className="shrink-0" />
            <span>{t("passportPrevPage")}</span>
          </button>

          <span
            data-testid="passport-page-indicator"
            className="text-xs font-mono font-bold tracking-[0.14em] text-[#68707D] dark:text-[#8B93A1] tabular-nums whitespace-nowrap shrink-0"
          >
            {t("passportPageLabel")
              .replace("{current}", formattedCurrent)
              .replace("{total}", formattedTotal)}
          </span>

          <button
            type="button"
            data-testid="passport-next-page"
            disabled={safePage >= totalPages - 1}
            onClick={() =>
              setCurrentPage((p) => Math.min(totalPages - 1, p + 1))
            }
            className="h-9 px-3 rounded-xl border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-white/[0.05] hover:bg-[#F0F2F5] dark:hover:bg-white/[0.12] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-[#1A1D23] dark:text-[#ECEFF4] inline-flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer"
          >
            <span>{t("passportNextPage")}</span>
            <ChevronRight size={14} className="shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

export default PassportModal;
