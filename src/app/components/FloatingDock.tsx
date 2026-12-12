import React, {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { User as UserIcon } from "lucide-react";
import { User } from "../../types";
import { useTranslation } from "../../shared/contexts/LocalizationContext";
import {
  canUseChromiumSvgBackdropRefraction,
  generateDropletSdfDataUrl,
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

const DOCK_PADDING_PX = 5;
const DOCK_HEIGHT_PX = 54;
const DOCK_ROW_HEIGHT_PX = DOCK_HEIGHT_PX - DOCK_PADDING_PX * 2; // 44
const DROPLET_W = 86;
const DROPLET_H = 66;
const DROPLET_RADIUS = 33;
const DROPLET_BEZEL = 24;
const DROPLET_TOP_PX = (DOCK_HEIGHT_PX - DROPLET_H) / 2; // -6 (protrudes)
const DROPLET_MIRROR_SCALE = 0.9;
const DROPLET_MIRROR_TY =
  DROPLET_H / 2 - (DOCK_ROW_HEIGHT_PX / 2) * DROPLET_MIRROR_SCALE;
const DROPLET_VISIBLE_OPACITY = 0.08;

// Damped spring constants (stiffness k, damping c), unit mass.
const X_K = 380;
const X_C = 26;
const OPEN_K = 300;
const OPEN_C = 17; // under-damped: bouncy bloom settle

const ICON_ACTIVE = "text-[#1A1D23] dark:text-white";
const ICON_INACTIVE = "text-[#1A1D23]/45 dark:text-white/45";

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

const prefersReducedMotion = (): boolean => {
  try {
    return (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  } catch {
    return false;
  }
};

interface DropletPhysics {
  x: number; // droplet center, row-local px
  vx: number;
  open: number; // bloom 0..1 (overshoots on settle)
  vOpen: number;
  sx: number;
  sy: number;
  targetX: number;
  targetOpen: number;
  raf: number;
  last: number;
}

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
  const baseRowRef = useRef<HTMLDivElement>(null);
  const dropletRef = useRef<HTMLDivElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const sdfImageRef = useRef<SVGFEImageElement>(null);
  const dockScrubStateRef = useRef<{
    pointerId: number;
    startX: number;
    moved: boolean;
  } | null>(null);
  const lastScrubEndTimeRef = useRef<number>(0);
  const [navWidth, setNavWidth] = useState(0);
  const [hasSdf, setHasSdf] = useState(false);
  const physicsRef = useRef<DropletPhysics>({
    x: 0,
    vx: 0,
    open: 0,
    vOpen: 0,
    sx: 1,
    sy: 1,
    targetX: 0,
    targetOpen: 0,
    raf: 0,
    last: 0,
  });

  // Track dock width so the droplet's mirror can be positioned in px.
  useEffect(() => {
    const nav = mobileDockNavRef.current;
    if (!nav) return;
    const measure = () => {
      const w = nav.getBoundingClientRect().width;
      if (w > 0) setNavWidth(w);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);

  // Chromium only: inward-pinching SDF refraction map, generated once.
  useEffect(() => {
    if (!canUseChromiumSvgBackdropRefraction()) return;
    const url = generateDropletSdfDataUrl(
      DROPLET_W,
      DROPLET_H,
      DROPLET_RADIUS,
      DROPLET_BEZEL,
      true
    );
    if (!url || !sdfImageRef.current) return;
    sdfImageRef.current.setAttribute("href", url);
    setHasSdf(true);
  }, []);

  const totalSlots = tabs.length + 1; // tabs + profile
  const profileSlot = tabs.length;
  const activeTabIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.id === activeTab)
  );
  const restingSlot = isProfileMenuOpen ? profileSlot : activeTabIndex;
  const effectiveDockSlot = dockDragSlot !== null ? dockDragSlot : restingSlot;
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
    if (rect.width > 0 && rect.width !== navWidth) setNavWidth(rect.width);
    const slotWidth = Math.max(
      1,
      (rect.width - DOCK_PADDING_PX * 2) / totalSlots
    );
    const rawSlot = (e.clientX - rect.left - DOCK_PADDING_PX) / slotWidth - 0.5;
    const clampedSlot = Math.max(0, Math.min(totalSlots - 1, rawSlot));
    onDockDragSlotChange(clampedSlot);

    const targetTab = tabs[Math.round(clampedSlot)];
    if (isProfileMenuOpen) {
      onCloseProfileMenu();
    }
    if (targetTab && activeTab !== targetTab.id) {
      onSelectTab(targetTab.id);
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

  const renderProfileGlyph = (isOn: boolean) => {
    if (user) {
      const ring = isOn
        ? "ring-2 ring-[#1A1D23] dark:ring-white"
        : "ring-1 ring-black/10 dark:ring-white/25";
      if (user.picture) {
        return (
          <img
            src={user.picture}
            alt={user.name || "User"}
            referrerPolicy="no-referrer"
            className={`w-7 h-7 rounded-full object-cover transition-all ${ring}`}
          />
        );
      }
      return (
        <div
          className={`w-7 h-7 rounded-full bg-black/10 dark:bg-white/15 font-semibold flex items-center justify-center text-xs ${ring}`}
        >
          {user.name ? user.name[0].toUpperCase() : <UserIcon size={15} />}
        </div>
      );
    }
    return <UserIcon size={21} strokeWidth={isOn ? 2.4 : 1.9} />;
  };

  // Geometry (row-local px: origin = left edge of the icon row).
  const rowWidth = Math.max(1, navWidth - DOCK_PADDING_PX * 2);
  const slotWidth = rowWidth / totalSlots;
  const targetX = (effectiveDockSlot + 0.5) * slotWidth;
  const mirrorActiveSlot = Math.round(effectiveDockSlot);

  // Paint the droplet + hole-punch the base icon row from the physics state.
  const paintDroplet = () => {
    const p = physicsRef.current;
    const droplet = dropletRef.current;
    if (!droplet) return;
    const dropOpacity = clamp(p.open * 1.4, 0, 1);
    const bloom = 0.55 + 0.45 * p.open;
    const scaleX = Math.max(0.01, bloom * p.sx);
    const scaleY = Math.max(0.01, bloom * p.sy);
    const isOpen = dropOpacity > DROPLET_VISIBLE_OPACITY;

    droplet.style.transform = `translate3d(${(
      DOCK_PADDING_PX +
      p.x -
      DROPLET_W / 2
    ).toFixed(2)}px, 0, 0) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;
    droplet.style.opacity = dropOpacity.toFixed(3);
    droplet.style.visibility = dropOpacity > 0.002 ? "visible" : "hidden";
    droplet.style.setProperty(
      "--glint-x",
      clamp(p.vx / 900, -1, 1).toFixed(3)
    );
    droplet.dataset.open = isOpen ? "true" : "false";

    if (mirrorRef.current) {
      mirrorRef.current.style.transform = `translate3d(${(
        DROPLET_W / 2 -
        p.x * DROPLET_MIRROR_SCALE
      ).toFixed(2)}px, ${DROPLET_MIRROR_TY.toFixed(2)}px, 0) scale(${DROPLET_MIRROR_SCALE})`;
    }

    const baseRow = baseRowRef.current;
    if (baseRow) {
      if (isOpen) {
        const half = (DROPLET_W / 2) * scaleX;
        const x1 = (p.x - half).toFixed(1);
        const x2 = (p.x + half).toFixed(1);
        baseRow.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${x1}px 0, ${x1}px 100%, ${x2}px 100%, ${x2}px 0, ${x1}px 0)`;
      } else {
        baseRow.style.clipPath = "none";
      }
    }
  };

  // Damped spring jelly physics (position, bloom, velocity-coupled squash).
  useLayoutEffect(() => {
    const p = physicsRef.current;
    p.targetX = targetX;
    p.targetOpen = isScrubbing ? 1 : 0;

    const cancel = () => {
      if (p.raf) cancelAnimationFrame(p.raf);
      p.raf = 0;
      p.last = 0;
    };

    const snap = () => {
      cancel();
      p.x = p.targetX;
      p.vx = 0;
      p.open = p.targetOpen;
      p.vOpen = 0;
      p.sx = 1;
      p.sy = 1;
      paintDroplet();
    };

    if (prefersReducedMotion() || typeof requestAnimationFrame !== "function") {
      snap();
      return cancel;
    }

    // Droplet is hidden: appear right under the finger instead of sliding in.
    if (p.open < 0.01 && p.targetOpen === 1 && !p.raf) {
      p.x = p.targetX;
      p.vx = 0;
    }

    const step = (now: number) => {
      const dt = p.last ? clamp((now - p.last) / 1000, 0.001, 1 / 30) : 1 / 60;
      p.last = now;

      p.vx += (-X_K * (p.x - p.targetX) - X_C * p.vx) * dt;
      p.x += p.vx * dt;
      p.vOpen += (-OPEN_K * (p.open - p.targetOpen) - OPEN_C * p.vOpen) * dt;
      p.open += p.vOpen * dt;

      const stretch = clamp(Math.abs(p.vx) * 0.00018, 0, 0.2);
      p.sx = 1 + stretch;
      p.sy = 1 - stretch * 0.55;

      const settled =
        Math.abs(p.x - p.targetX) < 0.05 &&
        Math.abs(p.vx) < 0.5 &&
        Math.abs(p.open - p.targetOpen) < 0.002 &&
        Math.abs(p.vOpen) < 0.02;
      if (settled) {
        snap();
        return;
      }
      paintDroplet();
      p.raf = requestAnimationFrame(step);
    };

    if (!p.raf) {
      p.last = 0;
      p.raf = requestAnimationFrame(step);
    }
  }, [targetX, isScrubbing, navWidth]);

  // Always cancel the animation frame on unmount.
  useEffect(() => {
    const p = physicsRef.current;
    return () => {
      if (p.raf) cancelAnimationFrame(p.raf);
      p.raf = 0;
    };
  }, []);

  return (
    <>
      {/* Bottom scroll edge fade: scrolled cards dissolve softly into the dock */}
      <div
        aria-hidden="true"
        data-testid="mobile-dock-edge-fade"
        className="md:hidden fixed inset-x-0 bottom-0 h-32 z-40 pointer-events-none mobile-dock-edge-fade"
      />
      <div className="md:hidden fixed bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-4 max-w-[360px] mx-auto z-50 pointer-events-none">
        {/* Hidden SDF refraction filter for the droplet (Chromium only) */}
        <svg
          aria-hidden="true"
          focusable="false"
          width="0"
          height="0"
          className="absolute pointer-events-none"
        >
          <defs>
            <filter
              id="lg-droplet-refract"
              colorInterpolationFilters="sRGB"
              x="0"
              y="0"
              width={DROPLET_W}
              height={DROPLET_H}
              filterUnits="userSpaceOnUse"
            >
              <feImage
                ref={sdfImageRef}
                x="0"
                y="0"
                width={DROPLET_W}
                height={DROPLET_H}
                preserveAspectRatio="none"
                result="lg-droplet-map"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="lg-droplet-map"
                scale="44"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>

        <nav
          ref={mobileDockNavRef}
          aria-label="Mobile Navigation"
          onPointerDown={handleDockPointerDown}
          onPointerMove={handleDockPointerMove}
          onPointerUp={handleDockPointerUpOrCancel}
          onPointerCancel={handleDockPointerUpOrCancel}
          className="pointer-events-auto ios27-dock rounded-full p-[5px] relative h-[54px] w-full min-w-0 touch-none select-none"
        >
          {/* Quiet resting pill behind the active icon */}
          <div
            aria-hidden="true"
            data-testid="mobile-dock-active-pill"
            className={`absolute top-[5px] bottom-[5px] left-[5px] rounded-full dock-pill-active ${
              isScrubbing ? "is-scrubbing opacity-0" : "opacity-100"
            } pointer-events-none z-0`}
            style={{
              width: `calc((100% - ${DOCK_PADDING_PX * 2}px) / ${totalSlots})`,
              transform: `translate3d(${(effectiveDockSlot * 100).toFixed(2)}%, 0, 0) scale(1)`,
            }}
          />

          {/* Base 6-slot icon row (hole-punched under the open droplet) */}
          <div
            ref={baseRowRef}
            data-testid="mobile-dock-base-row"
            className="relative z-10 grid grid-cols-6 items-center w-full h-full"
          >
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
                  className={`relative flex items-center justify-center h-11 rounded-full transition-colors duration-200 select-none cursor-pointer active:scale-95 ${
                    isActive ? ICON_ACTIVE : ICON_INACTIVE
                  }`}
                >
                  <div className="relative flex items-center justify-center">
                    <tab.icon size={21} strokeWidth={isActive ? 2.4 : 1.9} />
                    {tab.alert && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 bg-ns-red rounded-full ring-2 ring-white dark:ring-[#14171F]" />
                    )}
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              data-testid="mobile-dock-profile-btn"
              onClick={() => {
                if (Date.now() - lastScrubEndTimeRef.current < 250) return;
                onToggleProfileMenu();
              }}
              aria-label={user ? user.name || "User Profile" : t("more")}
              aria-expanded={isProfileMenuOpen}
              className={`relative flex items-center justify-center h-11 rounded-full transition-colors duration-200 select-none cursor-pointer active:scale-95 ${
                isProfileMenuOpen ? ICON_ACTIVE : ICON_INACTIVE
              }`}
            >
              <div className="relative flex items-center justify-center">
                {renderProfileGlyph(isProfileMenuOpen)}
              </div>
            </button>
          </div>
        </nav>

        {/* Protruding colorless water droplet: a SIBLING of <nav> so its own
            backdrop-filter refracts the dock edge + scrolling cards with zero
            nested backdrop-filter. Painted imperatively by the spring loop. */}
        <div
          ref={dropletRef}
          aria-hidden="true"
          data-testid="mobile-dock-droplet"
          data-open="false"
          className={`absolute left-0 w-[86px] h-[66px] rounded-full dock-droplet overflow-hidden pointer-events-none z-20 ${
            hasSdf ? "has-sdf" : ""
          }`}
          style={{
            top: `${DROPLET_TOP_PX}px`,
            visibility: "hidden",
            opacity: 0,
          }}
        >
          <div
            ref={mirrorRef}
            data-testid="mobile-dock-droplet-mirror"
            className="absolute left-0 top-0 grid items-center"
            style={{
              width: `${rowWidth}px`,
              height: `${DOCK_ROW_HEIGHT_PX}px`,
              gridTemplateColumns: `repeat(${totalSlots}, minmax(0, 1fr))`,
              transformOrigin: "0 0",
            }}
          >
            {tabs.map((tab, idx) => (
              <div
                key={tab.id}
                className={`flex items-center justify-center h-11 ${
                  idx === mirrorActiveSlot ? ICON_ACTIVE : ICON_INACTIVE
                }`}
              >
                <tab.icon
                  size={21}
                  strokeWidth={idx === mirrorActiveSlot ? 2.4 : 1.9}
                />
              </div>
            ))}
            <div
              className={`flex items-center justify-center h-11 ${
                mirrorActiveSlot === profileSlot ? ICON_ACTIVE : ICON_INACTIVE
              }`}
            >
              {renderProfileGlyph(mirrorActiveSlot === profileSlot)}
            </div>
          </div>
        </div>

        {/* Mobile Profile Popover floating above dock */}
        {isProfileMenuOpen && (
          <div
            ref={mobileProfileMenuRef}
            className="pointer-events-auto ios27-dock-popover absolute bottom-full mb-3 right-0 w-64 rounded-[26px] p-1.5 text-slate-900 dark:text-slate-100 z-50 animate-in slide-in-from-bottom-3 fade-in duration-200 origin-bottom-right select-none"
            role="menu"
          >
            {profileMenuContent}
          </div>
        )}
      </div>
    </>
  );
};
