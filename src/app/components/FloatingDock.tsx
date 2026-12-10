import React, { useEffect, useRef, useState } from "react";
import { User as UserIcon } from "lucide-react";
import { User } from "../../types";
import { useTranslation } from "../../shared/contexts/LocalizationContext";
import {
  canUseChromiumSvgBackdropRefraction,
  generateRoundedRectSdfDataUrl,
} from "../../shared/services/liquidGlassService";

export type DetailTabId =
  | "dashboard"
  | "itinerary"
  | "checklist"
  | "expenses"
  | "flights";

export interface FloatingDockTab {
  id: DetailTabId;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  alert?: boolean;
}

export interface FloatingDockProps {
  tabs: FloatingDockTab[];
  activeTab: DetailTabId;
  user: User | null;
  isProfileMenuOpen: boolean;
  dockDragSlot: number | null;
  mobileProfileMenuRef: React.RefObject<HTMLDivElement | null>;
  profileMenuContent: React.ReactNode;
  onSelectTab: (tabId: DetailTabId) => void;
  onCloseProfileMenu: () => void;
  onOpenProfileMenu: () => void;
  onToggleProfileMenu: () => void;
  onDockDragSlotChange: (slot: number | null) => void;
  onScrubbingChange?: (isScrubbing: boolean) => void;
}

const DOCK_PADDING_PX = 4;

export const FloatingDock: React.FC<FloatingDockProps> = ({
  tabs,
  activeTab,
  user,
  isProfileMenuOpen,
  dockDragSlot,
  mobileProfileMenuRef,
  profileMenuContent,
  onSelectTab,
  onCloseProfileMenu,
  onToggleProfileMenu,
  onDockDragSlotChange,
  onScrubbingChange,
}) => {
  const { t } = useTranslation();
  const mobileDockNavRef = useRef<HTMLElement>(null);
  const orbRef = useRef<HTMLButtonElement>(null);
  const barImageRef = useRef<SVGFEImageElement>(null);
  const orbImageRef = useRef<SVGFEImageElement>(null);
  const dockScrubStateRef = useRef<{
    pointerId: number;
    startX: number;
    moved: boolean;
  } | null>(null);
  const lastScrubEndTimeRef = useRef<number>(0);
  const [isRefracting, setIsRefracting] = useState(false);

  // Tier 2: Chromium SVG backdrop refraction. Maps are (re)generated on resize.
  useEffect(() => {
    if (!canUseChromiumSvgBackdropRefraction()) return;
    if (typeof ResizeObserver === "undefined") return;
    const nav = mobileDockNavRef.current;
    const orb = orbRef.current;
    if (!nav || !orb) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const applyMap = (
      el: HTMLElement,
      image: SVGFEImageElement | null,
      bezel: number
    ): boolean => {
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      if (!image || w < 2 || h < 2) return false;
      const url = generateRoundedRectSdfDataUrl(w, h, h / 2, bezel);
      if (!url) return false;
      image.setAttribute("href", url);
      image.setAttribute("width", String(w));
      image.setAttribute("height", String(h));
      const filter = image.parentElement;
      filter?.setAttribute("width", String(w));
      filter?.setAttribute("height", String(h));
      return true;
    };
    const update = () => {
      const barOk = applyMap(nav, barImageRef.current, 14);
      const orbOk = applyMap(orb, orbImageRef.current, 16);
      setIsRefracting(barOk && orbOk);
    };
    const observer = new ResizeObserver(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(update, 120);
    });
    observer.observe(nav);
    observer.observe(orb);
    update();

    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  const activeTabIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.id === activeTab)
  );
  const effectiveDockSlot =
    dockDragSlot !== null ? dockDragSlot : activeTabIndex;
  const isScrubbing = dockDragSlot !== null;

  const handleDockPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    dockScrubStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      moved: false,
    };
  };

  const handleDockPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const scrub = dockScrubStateRef.current;
    if (!scrub || scrub.pointerId !== e.pointerId || !mobileDockNavRef.current)
      return;
    if (!scrub.moved) {
      if (Math.abs(e.clientX - scrub.startX) <= 4) return;
      scrub.moved = true;
      onScrubbingChange?.(true);
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported in test/browser environment
      }
    }
    const rect = mobileDockNavRef.current.getBoundingClientRect();
    const totalSlots = tabs.length;
    const slotWidth = Math.max(
      1,
      (rect.width - DOCK_PADDING_PX * 2) / totalSlots
    );
    const rawSlot = (e.clientX - rect.left - DOCK_PADDING_PX) / slotWidth - 0.5;
    const clampedSlot = Math.max(0, Math.min(totalSlots - 1, rawSlot));
    onDockDragSlotChange(clampedSlot);

    const targetTab = tabs[Math.round(clampedSlot)];
    if (targetTab) {
      if (isProfileMenuOpen) {
        onCloseProfileMenu();
      }
      if (activeTab !== targetTab.id) {
        onSelectTab(targetTab.id);
      }
    }
  };

  const handleDockPointerUpOrCancel = (e: React.PointerEvent<HTMLElement>) => {
    const scrub = dockScrubStateRef.current;
    if (!scrub || scrub.pointerId !== e.pointerId) return;
    if (scrub.moved) {
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore if pointer capture is unsupported
      }
      lastScrubEndTimeRef.current = Date.now();
      onDockDragSlotChange(null);
      onScrubbingChange?.(false);
    }
    dockScrubStateRef.current = null;
  };

  const refractClass = isRefracting ? "is-refracting" : "";

  return (
    <div className="md:hidden fixed bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-4 max-w-[360px] mx-auto z-50 pointer-events-none">
      {/* Tier 2 refraction filters (Chromium only; maps are filled at runtime) */}
      <svg
        aria-hidden="true"
        focusable="false"
        width="0"
        height="0"
        style={{ position: "absolute", pointerEvents: "none" }}
      >
        <defs>
          <filter
            id="lg-refract-bar"
            filterUnits="userSpaceOnUse"
            primitiveUnits="userSpaceOnUse"
            x="0"
            y="0"
            width="1"
            height="1"
            colorInterpolationFilters="sRGB"
          >
            <feImage
              ref={barImageRef}
              x="0"
              y="0"
              width="1"
              height="1"
              preserveAspectRatio="none"
              result="lg-bar-map"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="lg-bar-map"
              scale="22"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
          <filter
            id="lg-refract-orb"
            filterUnits="userSpaceOnUse"
            primitiveUnits="userSpaceOnUse"
            x="0"
            y="0"
            width="1"
            height="1"
            colorInterpolationFilters="sRGB"
          >
            <feImage
              ref={orbImageRef}
              x="0"
              y="0"
              width="1"
              height="1"
              preserveAspectRatio="none"
              result="lg-orb-map"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="lg-orb-map"
              scale="26"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <div className="flex items-center gap-2">
        <nav
          ref={mobileDockNavRef}
          aria-label="Mobile Navigation"
          onPointerDown={handleDockPointerDown}
          onPointerMove={handleDockPointerMove}
          onPointerUp={handleDockPointerUpOrCancel}
          onPointerCancel={handleDockPointerUpOrCancel}
          className={`pointer-events-auto lg-surface lg-capsule ios27-dock ${refractClass} rounded-full p-1 relative grid grid-cols-5 items-center h-14 min-w-0 flex-1 overflow-visible touch-none select-none`}
        >
          <div
            aria-hidden="true"
            data-testid="mobile-dock-active-pill"
            className={`absolute top-1 bottom-1 left-1 rounded-full dock-pill-active ${
              isScrubbing ? "dock-pill-scrubbing" : ""
            } pointer-events-none z-0 ${
              isProfileMenuOpen ? "opacity-30" : "opacity-100"
            }`}
            style={{
              width: `calc((100% - 8px) / ${tabs.length})`,
              transform: `translate3d(${(effectiveDockSlot * 100).toFixed(2)}%, 0, 0) scale(${
                isScrubbing ? "1.16, 1.14" : 1
              })`,
            }}
          />

          {tabs.map((tab) => {
            const isActive = activeTab === tab.id && !isProfileMenuOpen;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (Date.now() - lastScrubEndTimeRef.current < 250) return;
                  onCloseProfileMenu();
                  onSelectTab(tab.id);
                }}
                aria-label={tab.label}
                title={tab.label}
                className={`relative z-10 flex items-center justify-center h-12 rounded-full transition-colors duration-200 select-none cursor-pointer active:scale-90 ${
                  isActive
                    ? "text-ns-blue"
                    : "text-slate-600 dark:text-white/70 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <div
                  className={`relative flex items-center justify-center transition-transform duration-300 ease-spring ${
                    isActive ? "scale-110" : "scale-100"
                  }`}
                >
                  <tab.icon size={21} strokeWidth={isActive ? 2.5 : 1.9} />
                  {tab.alert && (
                    <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 bg-ns-red rounded-full ring-2 ring-white dark:ring-[#14171F]" />
                  )}
                </div>
              </button>
            );
          })}
        </nav>

        {/* Detached circular Liquid Glass orb: Profile / Settings */}
        <button
          ref={orbRef}
          type="button"
          data-testid="mobile-dock-profile-btn"
          onClick={() => {
            if (Date.now() - lastScrubEndTimeRef.current < 250) return;
            onToggleProfileMenu();
          }}
          aria-label={user ? user.name || "User Profile" : t("more")}
          aria-expanded={isProfileMenuOpen}
          className={`pointer-events-auto lg-surface lg-orb ${refractClass} w-14 h-14 rounded-full shrink-0 flex items-center justify-center select-none cursor-pointer ${
            isProfileMenuOpen
              ? "text-ns-blue"
              : "text-slate-600 dark:text-white/70 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <div
            className={`relative z-10 flex items-center justify-center transition-transform duration-300 ease-spring ${
              isProfileMenuOpen ? "scale-110" : "scale-100"
            }`}
          >
            {user ? (
              user.picture ? (
                <img
                  src={user.picture}
                  alt={user.name || "User"}
                  referrerPolicy="no-referrer"
                  className={`w-8 h-8 rounded-full object-cover transition-all ${
                    isProfileMenuOpen
                      ? "ring-2 ring-primary"
                      : "ring-1 ring-black/10 dark:ring-white/25"
                  }`}
                />
              ) : (
                <div
                  className={`w-8 h-8 rounded-full bg-primary/20 text-primary font-bold flex items-center justify-center text-xs ${
                    isProfileMenuOpen
                      ? "ring-2 ring-primary"
                      : "ring-1 ring-black/10 dark:ring-white/25"
                  }`}
                >
                  {user.name ? (
                    user.name[0].toUpperCase()
                  ) : (
                    <UserIcon size={15} />
                  )}
                </div>
              )
            ) : (
              <UserIcon size={22} strokeWidth={isProfileMenuOpen ? 2.5 : 1.9} />
            )}
          </div>
        </button>
      </div>

      {/* Mobile Profile Popover floating above dock */}
      {isProfileMenuOpen && (
        <div
          ref={mobileProfileMenuRef}
          className="pointer-events-auto absolute bottom-full mb-3 right-0 w-64 rounded-3xl p-1.5 shadow-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/95 dark:bg-[#18181b]/95 backdrop-blur-2xl text-slate-900 dark:text-slate-100 z-50 animate-in slide-in-from-bottom-3 fade-in duration-200 origin-bottom-right select-none"
          role="menu"
        >
          {profileMenuContent}
        </div>
      )}
    </div>
  );
};
