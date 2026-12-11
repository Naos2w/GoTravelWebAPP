import React, { useEffect, useRef, useState } from "react";
import { User as UserIcon } from "lucide-react";
import { User } from "../../types";
import { useTranslation } from "../../shared/contexts/LocalizationContext";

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

const DOCK_PADDING_PX = 6;
const DROPLET_MAGNIFICATION = 1.18;
const DROPLET_EXTRA_WIDTH_PX = 8;
const DOCK_HEIGHT_PX = 56;
const DROPLET_HEIGHT_PX = DOCK_HEIGHT_PX - DOCK_PADDING_PX * 2 + 4;
const DROPLET_TOP_PX = (DOCK_HEIGHT_PX - DROPLET_HEIGHT_PX) / 2;

const ICON_ACTIVE = "text-[#1A1D23] dark:text-white";
const ICON_INACTIVE = "text-[#1A1D23]/45 dark:text-white/45";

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
  const dockScrubStateRef = useRef<{
    pointerId: number;
    startX: number;
    moved: boolean;
  } | null>(null);
  const lastScrubEndTimeRef = useRef<number>(0);
  const [navWidth, setNavWidth] = useState(0);

  // Track dock width so the droplet's magnified mirror can be positioned in px.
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

  // Geometry for the scrubbing droplet (all in dock-local px).
  const slotWidth = Math.max(1, (navWidth - DOCK_PADDING_PX * 2) / totalSlots);
  const dropletWidth = slotWidth + DROPLET_EXTRA_WIDTH_PX;
  const uCenter =
    DOCK_PADDING_PX + ((dockDragSlot ?? effectiveDockSlot) + 0.5) * slotWidth;
  const dropletX = uCenter - dropletWidth / 2;
  const worldTx = dropletWidth / 2 - uCenter * DROPLET_MAGNIFICATION;
  const worldTy =
    DROPLET_HEIGHT_PX / 2 - (DOCK_HEIGHT_PX / 2) * DROPLET_MAGNIFICATION;
  const nearestSlot = dockDragSlot !== null ? Math.round(dockDragSlot) : -1;

  return (
    <>
      {/* Bottom scroll edge fade: scrolled cards dissolve softly into the dock */}
      <div
        aria-hidden="true"
        data-testid="mobile-dock-edge-fade"
        className="md:hidden fixed inset-x-0 bottom-0 h-32 z-40 pointer-events-none bg-gradient-to-t from-[#F5F6F8]/90 via-[#F5F6F8]/45 to-transparent dark:from-[#0B0D11]/92 dark:via-[#0B0D11]/45 dark:to-transparent"
      />
      <div className="md:hidden fixed bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-4 max-w-[360px] mx-auto z-50 pointer-events-none">
        <nav
          ref={mobileDockNavRef}
          aria-label="Mobile Navigation"
          onPointerDown={handleDockPointerDown}
          onPointerMove={handleDockPointerMove}
          onPointerUp={handleDockPointerUpOrCancel}
          onPointerCancel={handleDockPointerUpOrCancel}
          className="pointer-events-auto ios27-dock rounded-full p-1.5 relative grid grid-cols-6 items-center h-14 w-full min-w-0 overflow-visible touch-none select-none"
        >
          {/* Quiet resting pill behind the active icon */}
          <div
            aria-hidden="true"
            data-testid="mobile-dock-active-pill"
            className={`absolute top-1.5 bottom-1.5 left-1.5 rounded-full dock-pill-active ${
              isScrubbing ? "is-scrubbing opacity-0" : "opacity-100"
            } pointer-events-none z-0`}
            style={{
              width: `calc((100% - ${DOCK_PADDING_PX * 2}px) / ${totalSlots})`,
              transform: `translate3d(${(effectiveDockSlot * 100).toFixed(2)}%, 0, 0) scale(1)`,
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
                className={`relative z-10 flex items-center justify-center h-11 rounded-full transition-colors duration-200 select-none cursor-pointer active:scale-95 ${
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
            className={`relative z-10 flex items-center justify-center h-11 rounded-full transition-colors duration-200 select-none cursor-pointer active:scale-95 ${
              isProfileMenuOpen ? ICON_ACTIVE : ICON_INACTIVE
            }`}
          >
            <div className="relative flex items-center justify-center">
              {renderProfileGlyph(isProfileMenuOpen)}
            </div>
          </button>

          {/* Pill-shaped watery magnifier droplet (scrubbing only). No
              backdrop-filter here: a 1.18x mirror of the icon row is clipped
              inside it. */}
          {isScrubbing && navWidth > 0 && (
            <div
              aria-hidden="true"
              data-testid="mobile-dock-droplet"
              className="absolute left-0 rounded-full dock-droplet overflow-hidden pointer-events-none z-20"
              style={{
                top: `${DROPLET_TOP_PX}px`,
                width: `${dropletWidth}px`,
                height: `${DROPLET_HEIGHT_PX}px`,
                transform: `translate3d(${dropletX.toFixed(2)}px, 0, 0)`,
              }}
            >
              <div
                data-testid="mobile-dock-droplet-mirror"
                className="absolute left-0 top-0 grid items-center p-1.5"
                style={{
                  width: `${navWidth}px`,
                  height: `${DOCK_HEIGHT_PX}px`,
                  gridTemplateColumns: `repeat(${totalSlots}, minmax(0, 1fr))`,
                  transformOrigin: "0 0",
                  transform: `translate3d(${worldTx.toFixed(2)}px, ${worldTy.toFixed(2)}px, 0) scale(${DROPLET_MAGNIFICATION})`,
                }}
              >
                {tabs.map((tab, idx) => (
                  <div
                    key={tab.id}
                    className={`flex items-center justify-center h-11 ${
                      idx === nearestSlot ? ICON_ACTIVE : ICON_INACTIVE
                    }`}
                  >
                    <tab.icon
                      size={21}
                      strokeWidth={idx === nearestSlot ? 2.4 : 1.9}
                    />
                  </div>
                ))}
                <div
                  className={`flex items-center justify-center h-11 ${
                    nearestSlot === profileSlot ? ICON_ACTIVE : ICON_INACTIVE
                  }`}
                >
                  {renderProfileGlyph(nearestSlot === profileSlot)}
                </div>
              </div>
            </div>
          )}
        </nav>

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
