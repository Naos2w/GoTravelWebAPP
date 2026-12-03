import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Globe2,
  Download,
  Check,
  ChevronUp,
  ChevronDown,
  Plane,
  Flag,
  Compass,
  Route,
  BookMarked,
} from "lucide-react";
import { Language, Trip } from "../../types";
import { useTranslation } from "../../shared/contexts/LocalizationContext";
import { InfoTip } from "../../shared/components/InfoTip";
import { CountryFlag } from "../../shared/components/CountryFlag";
import {
  aggregateTravelFootprint,
  projectOrthographic,
  sampleGreatCircleArc3D,
  GlobePin,
  TravelFootprintData,
  VisitedCountry,
} from "./services/travelFootprintService";
import { WORLD_LAND_POLYGONS } from "./services/worldLandData";
import { PassportModal } from "./PassportModal";
import { extractPassportStamps } from "./services/passportStampService";

export interface TravelGlobeCardProps {
  trips: Trip[];
  language: Language;
  onHighlightTripIds?: (tripIds: string[] | null, label?: string) => void;
  activeHighlightLabel?: string | null;
  onSelectTrip?: (tripId: string) => void;
}

const DEG_TO_RAD = Math.PI / 180;
const TWO_PI = Math.PI * 2;
const MAX_PITCH = 1.22; // ~70 degrees
const AUTO_ROTATE_SPEED = 0.0022;
const INERTIA_DAMPING = 0.92;
const EASE_FACTOR = 0.14;
const PIN_HIT_RADIUS_PX = 18;
const MAX_SUBDIVIDE_DEG = 8;

interface ProjectedPinScreen {
  pin: GlobePin;
  x: number;
  y: number;
  z: number;
}

interface GlobePalette {
  oceanHighlight: string;
  oceanMid: string;
  oceanEdge: string;
  sphereRim: string;
  graticule: string;
  landFill: string;
  landStroke: string;
  arcShadow: string;
  arcStroke: string;
  arcActiveStroke: string;
  arcDimStroke: string;
  airportFill: string;
  placeFill: string;
  pinBorder: string;
  selectedRingFill: string;
  selectedRingStroke: string;
  labelBg: string;
  labelBorder: string;
  labelInk: string;
  exportBg: string;
  exportCardBg: string;
  exportBorder: string;
  exportInk: string;
  exportMuted: string;
}

const LIGHT_PALETTE: GlobePalette = {
  oceanHighlight: "#F2F6FB",
  oceanMid: "#E7EEF5",
  oceanEdge: "#D5E1EE",
  sphereRim: "rgba(59, 107, 155, 0.22)",
  graticule: "rgba(59, 107, 155, 0.10)",
  landFill: "#CBD6E3",
  landStroke: "rgba(104, 112, 125, 0.35)",
  arcShadow: "rgba(59, 107, 155, 0.16)",
  arcStroke: "rgba(59, 107, 155, 0.78)",
  arcActiveStroke: "#3B6B9B",
  arcDimStroke: "rgba(59, 107, 155, 0.26)",
  airportFill: "#3B6B9B",
  placeFill: "#4A7C64",
  pinBorder: "#FFFFFF",
  selectedRingFill: "rgba(59, 107, 155, 0.18)",
  selectedRingStroke: "#3B6B9B",
  labelBg: "rgba(255, 255, 255, 0.90)",
  labelBorder: "rgba(26, 29, 35, 0.10)",
  labelInk: "#1A1D23",
  exportBg: "#F5F6F8",
  exportCardBg: "#FFFFFF",
  exportBorder: "rgba(15, 23, 42, 0.08)",
  exportInk: "#1A1D23",
  exportMuted: "#68707D",
};

const DARK_PALETTE: GlobePalette = {
  oceanHighlight: "#192334",
  oceanMid: "#111824",
  oceanEdge: "#0B0F17",
  sphereRim: "rgba(106, 152, 198, 0.24)",
  graticule: "rgba(106, 152, 198, 0.12)",
  landFill: "#243042",
  landStroke: "rgba(139, 147, 161, 0.30)",
  arcShadow: "rgba(106, 152, 198, 0.16)",
  arcStroke: "rgba(106, 152, 198, 0.80)",
  arcActiveStroke: "#6A98C6",
  arcDimStroke: "rgba(106, 152, 198, 0.24)",
  airportFill: "#6A98C6",
  placeFill: "#6FA38A",
  pinBorder: "#14171F",
  selectedRingFill: "rgba(106, 152, 198, 0.20)",
  selectedRingStroke: "#6A98C6",
  labelBg: "rgba(20, 23, 31, 0.88)",
  labelBorder: "rgba(255, 255, 255, 0.14)",
  labelInk: "#ECEFF4",
  exportBg: "#0B0D11",
  exportCardBg: "#14171F",
  exportBorder: "rgba(255, 255, 255, 0.10)",
  exportInk: "#ECEFF4",
  exportMuted: "#8B93A1",
};

function normalizeAngle(rad: number): number {
  let a = rad % TWO_PI;
  if (a > Math.PI) a -= TWO_PI;
  if (a < -Math.PI) a += TWO_PI;
  return a;
}

function shortestAngleDiff(from: number, to: number): number {
  return normalizeAngle(to - from);
}

function clampPitch(rad: number): number {
  return Math.max(-MAX_PITCH, Math.min(MAX_PITCH, rad));
}

function subdivideRing(
  ring: ReadonlyArray<readonly [number, number]>
): Array<readonly [number, number]> {
  const out: Array<readonly [number, number]> = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    out.push(a);
    const dLng = b[0] - a[0];
    const dLat = b[1] - a[1];
    const span = Math.hypot(dLng, dLat);
    if (span > MAX_SUBDIVIDE_DEG && Math.abs(dLng) < 180) {
      const steps = Math.ceil(span / MAX_SUBDIVIDE_DEG);
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        out.push([a[0] + dLng * t, a[1] + dLat * t]);
      }
    }
  }
  return out;
}

const SUBDIVIDED_LAND_POLYGONS = WORLD_LAND_POLYGONS.map(subdivideRing);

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

/**
 * Computes yaw/pitch that centers the globe camera on (lat, lng).
 */
function targetAnglesForCoords(lat: number, lng: number): {
  yaw: number;
  pitch: number;
} {
  return {
    yaw: normalizeAngle(lng * DEG_TO_RAD),
    pitch: clampPitch(lat * DEG_TO_RAD),
  };
}

interface DrawGlobeParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  yaw: number;
  pitch: number;
  footprint: TravelFootprintData;
  selectedPinId: string | null;
  selectedTripIds: ReadonlySet<string> | null;
  isDark: boolean;
  cx?: number;
  cy?: number;
  radius?: number;
}

function drawGlobeScene({
  ctx,
  width,
  height,
  yaw,
  pitch,
  footprint,
  selectedPinId,
  selectedTripIds,
  isDark,
  cx: customCx,
  cy: customCy,
  radius: customRadius,
}: DrawGlobeParams): ProjectedPinScreen[] {
  const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;
  const cx = customCx ?? width / 2;
  const cy = customCy ?? height / 2;
  const radius = customRadius ?? Math.min(width, height) * 0.41;

  if (radius <= 4) return [];

  ctx.save();
  try {
  // 1. Ocean sphere with subtle 3D shading (no neon glow)
  const oceanGrad = ctx.createRadialGradient(
    cx - radius * 0.28,
    cy - radius * 0.28,
    radius * 0.08,
    cx,
    cy,
    radius
  );
  oceanGrad.addColorStop(0, palette.oceanHighlight);
  oceanGrad.addColorStop(0.55, palette.oceanMid);
  oceanGrad.addColorStop(1, palette.oceanEdge);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TWO_PI);
  ctx.fillStyle = oceanGrad;
  ctx.fill();
  ctx.clip();

  // 2. 30-degree graticule lines
  ctx.strokeStyle = palette.graticule;
  ctx.lineWidth = 0.8;

  for (let lat = -60; lat <= 60; lat += 30) {
    ctx.beginPath();
    let started = false;
    for (let lng = -180; lng <= 180; lng += 6) {
      const pt = projectOrthographic(lat, lng, yaw, pitch, radius, cx, cy);
      if (pt.visible) {
        if (!started) {
          ctx.moveTo(pt.x, pt.y);
          started = true;
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
      } else {
        started = false;
      }
    }
    ctx.stroke();
  }

  for (let lng = -180; lng < 180; lng += 30) {
    ctx.beginPath();
    let started = false;
    for (let lat = -84; lat <= 84; lat += 6) {
      const pt = projectOrthographic(lat, lng, yaw, pitch, radius, cx, cy);
      if (pt.visible) {
        if (!started) {
          ctx.moveTo(pt.x, pt.y);
          started = true;
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
      } else {
        started = false;
      }
    }
    ctx.stroke();
  }

  // 3. World landmass polygons (3D z >= 0 Sutherland-Hodgman clipped cleanly to front hemisphere)
  ctx.fillStyle = palette.landFill;
  ctx.strokeStyle = palette.landStroke;
  ctx.lineWidth = 0.75;
  ctx.lineJoin = "round";

  for (let pIdx = 0; pIdx < SUBDIVIDED_LAND_POLYGONS.length; pIdx++) {
    const ring = SUBDIVIDED_LAND_POLYGONS[pIdx];
    if (ring.length < 3) continue;

    // Project all vertices into camera space relative to (cx, cy)
    const camPts: Array<{ x: number; y: number; z: number }> = [];
    let anyVisible = false;
    for (let i = 0; i < ring.length; i++) {
      const [lng, lat] = ring[i];
      const pt = projectOrthographic(lat, lng, yaw, pitch, radius, cx, cy);
      if (pt.visible) anyVisible = true;
      camPts.push({ x: pt.x - cx, y: pt.y - cy, z: pt.z });
    }
    if (!anyVisible) continue;

    // Clip closed ring against z >= 0 half-space
    const clipped: Array<{ x: number; y: number; onHorizon: boolean }> = [];
    const n = camPts.length;
    for (let i = 0; i < n; i++) {
      const a = camPts[i];
      const b = camPts[(i + 1) % n];
      const aIn = a.z >= 0;
      const bIn = b.z >= 0;

      if (aIn && bIn) {
        clipped.push({ x: b.x, y: b.y, onHorizon: false });
      } else if (aIn && !bIn) {
        const denom = a.z - b.z;
        const t = denom !== 0 ? a.z / denom : 0.5;
        const ix = a.x + (b.x - a.x) * t;
        const iy = a.y + (b.y - a.y) * t;
        const len = Math.hypot(ix, iy) || 1;
        clipped.push({
          x: (ix / len) * radius,
          y: (iy / len) * radius,
          onHorizon: true,
        });
      } else if (!aIn && bIn) {
        const denom = b.z - a.z;
        const t = denom !== 0 ? -a.z / denom : 0.5;
        const ix = a.x + (b.x - a.x) * t;
        const iy = a.y + (b.y - a.y) * t;
        const len = Math.hypot(ix, iy) || 1;
        clipped.push({
          x: (ix / len) * radius,
          y: (iy / len) * radius,
          onHorizon: true,
        });
        clipped.push({ x: b.x, y: b.y, onHorizon: false });
      }
    }

    if (clipped.length < 3) continue;

    // Fill polygon, connecting horizon exit -> entry along the curved sphere limb
    ctx.beginPath();
    ctx.moveTo(cx + clipped[0].x, cy + clipped[0].y);
    for (let i = 1; i <= clipped.length; i++) {
      const prev = clipped[i - 1];
      const curr = clipped[i % clipped.length];
      if (prev.onHorizon && curr.onHorizon) {
        const a1 = Math.atan2(prev.y, prev.x);
        const a2 = Math.atan2(curr.y, curr.x);
        let diff = a2 - a1;
        if (diff > Math.PI) diff -= TWO_PI;
        if (diff < -Math.PI) diff += TWO_PI;
        ctx.arc(cx, cy, radius, a1, a1 + diff, diff < 0);
      } else {
        ctx.lineTo(cx + curr.x, cy + curr.y);
      }
    }
    ctx.closePath();
    ctx.fill();

    // Stroke only real coastline segments (skip artificial limb arcs)
    ctx.beginPath();
    for (let i = 0; i < clipped.length; i++) {
      const prev = clipped[i];
      const curr = clipped[(i + 1) % clipped.length];
      if (!(prev.onHorizon && curr.onHorizon)) {
        ctx.moveTo(cx + prev.x, cy + prev.y);
        ctx.lineTo(cx + curr.x, cy + curr.y);
      }
    }
    ctx.stroke();
  }

  ctx.restore();

  // 4. Crisp sphere limb border
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TWO_PI);
  ctx.strokeStyle = palette.sphereRim;
  ctx.lineWidth = 1;
  ctx.stroke();

  // 5. 3D elevated great-circle flight arcs (drawn above sphere so altitude lifts naturally)
  for (let aIdx = 0; aIdx < footprint.arcs.length; aIdx++) {
    const arc = footprint.arcs[aIdx];
    const peakAlt = Math.min(0.22, Math.max(0.06, arc.distanceKm / 42000));
    const samples = sampleGreatCircleArc3D(
      arc.fromLat,
      arc.fromLng,
      arc.toLat,
      arc.toLng,
      36,
      peakAlt
    );

    const isHighlighted =
      !selectedTripIds ||
      arc.tripIds.some((id) => selectedTripIds.has(id));

    // Ground shadow arc
    ctx.beginPath();
    let shadowStarted = false;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const pt = projectOrthographic(s.lat, s.lng, yaw, pitch, radius, cx, cy);
      if (pt.visible) {
        if (!shadowStarted) {
          ctx.moveTo(pt.x, pt.y);
          shadowStarted = true;
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
      } else {
        shadowStarted = false;
      }
    }
    ctx.strokeStyle = palette.arcShadow;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Elevated 3D arc
    ctx.beginPath();
    let arcStarted = false;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const liftedRadius = radius * (1 + s.altitude);
      const pt = projectOrthographic(
        s.lat,
        s.lng,
        yaw,
        pitch,
        liftedRadius,
        cx,
        cy
      );
      if (pt.visible) {
        if (!arcStarted) {
          ctx.moveTo(pt.x, pt.y);
          arcStarted = true;
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
      } else {
        arcStarted = false;
      }
    }

    ctx.strokeStyle = selectedTripIds
      ? isHighlighted
        ? palette.arcActiveStroke
        : palette.arcDimStroke
      : palette.arcStroke;
    ctx.lineWidth = selectedTripIds && isHighlighted ? 2.2 : 1.5;
    ctx.lineCap = "round";
    ctx.stroke();
  }

  // 6. Interactive airport pins (prominent with IATA labels) & subtle tiny place dots (no noisy place labels)
  const visiblePins: ProjectedPinScreen[] = [];
  for (let i = 0; i < footprint.pins.length; i++) {
    const pin = footprint.pins[i];
    const pt = projectOrthographic(pin.lat, pin.lng, yaw, pitch, radius, cx, cy);
    if (pt.visible) {
      visiblePins.push({ pin, x: pt.x, y: pt.y, z: pt.z });
    }
  }

  // Painter's algorithm: draw subtle place dots first, then closer airport pins on top
  visiblePins.sort((a, b) => {
    if (a.pin.kind !== b.pin.kind) {
      return a.pin.kind === "place" ? -1 : 1;
    }
    return a.z - b.z;
  });

  const drawnLabelRects: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

  for (let i = 0; i < visiblePins.length; i++) {
    const { pin, x, y } = visiblePins[i];
    const isAirport = pin.kind === "airport";

    if (!isAirport) {
      // Subtle tiny dot for itinerary places without noisy text labels
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(x, y, 2.0, 0, TWO_PI);
      ctx.fillStyle = palette.placeFill;
      ctx.fill();
      ctx.restore();
      continue;
    }

    const isSelected = pin.id === selectedPinId;
    const isTripHighlighted =
      !selectedTripIds || pin.tripIds.some((id) => selectedTripIds.has(id));
    const dotRadius = isSelected ? 5.2 : 4.2;

    if (isSelected) {
      // Calm static focus ring (no animate-ping / no neon glow)
      ctx.beginPath();
      ctx.arc(x, y, 10.5, 0, TWO_PI);
      ctx.fillStyle = palette.selectedRingFill;
      ctx.fill();
      ctx.strokeStyle = palette.selectedRingStroke;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    ctx.save();
    ctx.globalAlpha = isTripHighlighted ? 1 : 0.45;
    ctx.beginPath();
    ctx.arc(x, y, dotRadius, 0, TWO_PI);
    ctx.fillStyle = palette.airportFill;
    ctx.fill();
    ctx.strokeStyle = palette.pinBorder;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Draw crisp monospace IATA airport badge without overlapping neighbors
    const badgeText = pin.code || null;

    if (badgeText) {
      ctx.font =
        '700 10px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
      const clipped =
        badgeText.length > 6 ? `${badgeText.slice(0, 5)}…` : badgeText;
      const metrics = ctx.measureText(clipped);
      const padX = 5;
      const boxW = metrics.width + padX * 2;
      const boxH = 16;
      const boxX = x + 7 + boxW > width - 2 ? x - 7 - boxW : x + 7;
      const boxY = y - boxH / 2;

      const overlaps =
        !isSelected &&
        drawnLabelRects.some(
          (r) =>
            boxX < r.x2 + 2 &&
            boxX + boxW + 2 > r.x1 &&
            boxY < r.y2 + 2 &&
            boxY + boxH + 2 > r.y1
        );

      if (!overlaps) {
        drawnLabelRects.push({
          x1: boxX,
          y1: boxY,
          x2: boxX + boxW,
          y2: boxY + boxH,
        });

        ctx.beginPath();
        const r = 5;
        ctx.moveTo(boxX + r, boxY);
        ctx.lineTo(boxX + boxW - r, boxY);
        ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + r);
        ctx.lineTo(boxX + boxW, boxY + boxH - r);
        ctx.quadraticCurveTo(
          boxX + boxW,
          boxY + boxH,
          boxX + boxW - r,
          boxY + boxH
        );
        ctx.lineTo(boxX + r, boxY + boxH);
        ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - r);
        ctx.lineTo(boxX, boxY + r);
        ctx.quadraticCurveTo(boxX, boxY, boxX + r, boxY);
        ctx.closePath();

        ctx.fillStyle = palette.labelBg;
        ctx.fill();
        ctx.strokeStyle = isSelected
          ? palette.selectedRingStroke
          : palette.labelBorder;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = palette.labelInk;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillText(clipped, boxX + padX, boxY + boxH / 2 + 0.5);
      }
    }
    ctx.restore();
  }

  return visiblePins;
  } finally {
    ctx.restore();
  }
}

export const TravelGlobeCard: React.FC<TravelGlobeCardProps> = ({
  trips,
  language,
  onHighlightTripIds,
  activeHighlightLabel,
  onSelectTrip,
}) => {
  const { t } = useTranslation();
  const [selectedYear, setSelectedYear] = useState<number | "all">("all");
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [selectedCountryCode, setSelectedCountryCode] = useState<string | null>(
    null
  );
  const [isPassportOpen, setIsPassportOpen] = useState(false);
  const [stampRevision, setStampRevision] = useState(0);
  const [isDark, setIsDark] = useState<boolean>(readIsDarkTheme);
  const [prefersReducedMotion, setPrefersReducedMotion] =
    useState<boolean>(readReducedMotion);
  const [exportSaved, setExportSaved] = useState(false);

  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const exportTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Compute footprint for active year filter
  const footprint = useMemo(
    () => aggregateTravelFootprint(trips, selectedYear),
    [trips, selectedYear]
  );

  // Reset year filter if selected year disappears from trips
  useEffect(() => {
    if (
      selectedYear !== "all" &&
      !footprint.stats.availableYears.includes(selectedYear)
    ) {
      setSelectedYear("all");
    }
  }, [selectedYear, footprint.stats.availableYears]);

  // Clear local selection if parent dismissed the highlight filter pill
  useEffect(() => {
    if (activeHighlightLabel === null) {
      setSelectedPinId(null);
      setSelectedCountryCode(null);
    }
  }, [activeHighlightLabel]);

  const airportPins = useMemo(
    () => footprint.pins.filter((p) => p.kind === "airport"),
    [footprint.pins]
  );

  const selectedPin = useMemo(
    () => airportPins.find((p) => p.id === selectedPinId) ?? null,
    [airportPins, selectedPinId]
  );

  const selectedCountry = useMemo(
    () =>
      (footprint.countries ?? []).find((c) => c.code === selectedCountryCode) ??
      null,
    [footprint.countries, selectedCountryCode]
  );

  const selectedTripIds = useMemo(() => {
    if (selectedCountry) return new Set(selectedCountry.tripIds);
    if (selectedPin) return new Set(selectedPin.tripIds);
    return null;
  }, [selectedCountry, selectedPin]);

  const hasActiveFocus = selectedPinId !== null || selectedCountryCode !== null;

  // Initial camera angle centered on top visited airport (or East Asia default)
  const initialFocus = useMemo(() => {
    if (airportPins.length > 0) {
      return targetAnglesForCoords(airportPins[0].lat, airportPins[0].lng);
    }
    if (footprint.pins.length > 0) {
      return targetAnglesForCoords(footprint.pins[0].lat, footprint.pins[0].lng);
    }
    return targetAnglesForCoords(25.08, 121.23);
  }, [airportPins, footprint.pins]);

  // Mutable animation & pointer interaction state (avoids React re-renders per frame)
  const animRef = useRef({
    yaw: initialFocus.yaw,
    pitch: initialFocus.pitch,
    vx: 0,
    vy: 0,
    targetYaw: null as number | null,
    targetPitch: null as number | null,
    isDragging: false,
    pointerId: null as number | null,
    lastX: 0,
    lastY: 0,
    dragDistance: 0,
    width: 300,
    height: 300,
    dpr: 1,
    projectedPins: [] as ProjectedPinScreen[],
  });

  // Keep latest reactive values accessible inside rAF loop without restarting it unnecessarily
  const latestRef = useRef({
    footprint,
    selectedPinId,
    selectedTripIds,
    hasActiveFocus,
    isDark,
    prefersReducedMotion,
  });
  latestRef.current = {
    footprint,
    selectedPinId,
    selectedTripIds,
    hasActiveFocus,
    isDark,
    prefersReducedMotion,
  };

  // Watch html.dark class changes for immediate Light/Dark canvas updates
  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
      return;
    }
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains("dark"));
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  // Watch prefers-reduced-motion media query
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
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

  // Cleanup export confirmation timeout on unmount
  useEffect(() => {
    return () => {
      if (exportTimerRef.current) {
        clearTimeout(exportTimerRef.current);
      }
    };
  }, []);

  // ResizeObserver + rAF render loop
  useEffect(() => {
    if (isCollapsed) return undefined;

    const canvas = canvasRef.current;
    const container = canvasContainerRef.current;
    if (!canvas || !container) return undefined;

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const cssW = Math.max(180, Math.round(rect.width || 300));
      const cssH = Math.max(180, Math.round(rect.height || 300));
      const dpr = Math.min(
        2.5,
        typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1
      );
      animRef.current.width = cssW;
      animRef.current.height = cssH;
      animRef.current.dpr = dpr;

      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return undefined;
    }

    syncCanvasSize();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(syncCanvasSize);
      resizeObserver.observe(container);
    }

    let rafId = 0;
    let active = true;

    const tick = () => {
      if (!active) return;

      const state = animRef.current;
      const {
        footprint: curFootprint,
        selectedPinId: curSelectedPinId,
        selectedTripIds: curSelectedTripIds,
        hasActiveFocus: curHasActiveFocus,
        isDark: curIsDark,
        prefersReducedMotion: reducedMotion,
      } = latestRef.current;

      if (!state.isDragging) {
        if (state.targetYaw !== null && state.targetPitch !== null) {
          if (reducedMotion) {
            state.yaw = state.targetYaw;
            state.pitch = state.targetPitch;
            state.targetYaw = null;
            state.targetPitch = null;
          } else {
            const dYaw = shortestAngleDiff(state.yaw, state.targetYaw);
            const dPitch = state.targetPitch - state.pitch;
            if (Math.abs(dYaw) < 0.002 && Math.abs(dPitch) < 0.002) {
              state.yaw = state.targetYaw;
              state.pitch = state.targetPitch;
              state.targetYaw = null;
              state.targetPitch = null;
            } else {
              state.yaw = normalizeAngle(state.yaw + dYaw * EASE_FACTOR);
              state.pitch = clampPitch(state.pitch + dPitch * EASE_FACTOR);
            }
          }
        } else if (
          !reducedMotion &&
          (Math.abs(state.vx) > 0.0002 || Math.abs(state.vy) > 0.0002)
        ) {
          state.yaw = normalizeAngle(state.yaw + state.vx);
          state.pitch = clampPitch(state.pitch + state.vy);
          state.vx *= INERTIA_DAMPING;
          state.vy *= INERTIA_DAMPING;
        } else if (!reducedMotion && !curHasActiveFocus) {
          state.vx = 0;
          state.vy = 0;
          state.yaw = normalizeAngle(state.yaw + AUTO_ROTATE_SPEED);
        }
      }

      ctx.save();
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      ctx.clearRect(0, 0, state.width, state.height);
      state.projectedPins = drawGlobeScene({
        ctx,
        width: state.width,
        height: state.height,
        yaw: state.yaw,
        pitch: state.pitch,
        footprint: curFootprint,
        selectedPinId: curSelectedPinId,
        selectedTripIds: curSelectedTripIds,
        isDark: curIsDark,
      });
      ctx.restore();

      if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      active = false;
      animRef.current.isDragging = false;
      animRef.current.pointerId = null;
      if (rafId && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(rafId);
      }
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
    };
  }, [isCollapsed]);

  const focusAndTogglePin = useCallback(
    (pin: GlobePin) => {
      if (selectedPinId === pin.id) {
        setSelectedPinId(null);
        setSelectedCountryCode(null);
        onHighlightTripIds?.(null);
        return;
      }

      setSelectedCountryCode(null);
      setSelectedPinId(pin.id);
      const target = targetAnglesForCoords(pin.lat, pin.lng);
      animRef.current.vx = 0;
      animRef.current.vy = 0;
      animRef.current.targetYaw = target.yaw;
      animRef.current.targetPitch = target.pitch;
      onHighlightTripIds?.(pin.tripIds, pin.code || pin.label);
    },
    [selectedPinId, onHighlightTripIds]
  );

  const focusAndToggleCountry = useCallback(
    (country: VisitedCountry) => {
      if (selectedCountryCode === country.code) {
        setSelectedCountryCode(null);
        setSelectedPinId(null);
        onHighlightTripIds?.(null);
        return;
      }

      setSelectedPinId(null);
      setSelectedCountryCode(country.code);
      const target = targetAnglesForCoords(country.lat, country.lng);
      animRef.current.vx = 0;
      animRef.current.vy = 0;
      animRef.current.targetYaw = target.yaw;
      animRef.current.targetPitch = target.pitch;
      const countryLabel =
        language === "zh" ? country.nameZh : country.nameEn;
      onHighlightTripIds?.(country.tripIds, countryLabel);
    },
    [selectedCountryCode, language, onHighlightTripIds]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const state = animRef.current;
      state.isDragging = true;
      state.pointerId = e.pointerId;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.dragDistance = 0;
      state.vx = 0;
      state.vy = 0;
      state.targetYaw = null;
      state.targetPitch = null;
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore in environments without pointer capture support
      }
    },
    []
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const state = animRef.current;
      if (!state.isDragging) return;

      const dx = e.clientX - state.lastX;
      const dy = e.clientY - state.lastY;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.dragDistance += Math.hypot(dx, dy);

      const sensitivity = 0.0065;
      const dYaw = -dx * sensitivity;
      const dPitch = dy * sensitivity;
      state.yaw = normalizeAngle(state.yaw + dYaw);
      state.pitch = clampPitch(state.pitch + dPitch);
      state.vx = dYaw * 0.7;
      state.vy = dPitch * 0.7;
    },
    []
  );

  const handlePointerEnd = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>, isCancel: boolean) => {
      const state = animRef.current;
      if (!state.isDragging) return;

      state.isDragging = false;
      try {
        if (state.pointerId !== null) {
          e.currentTarget.releasePointerCapture?.(state.pointerId);
        }
      } catch {
        // Ignore in environments without pointer capture support
      }
      state.pointerId = null;

      if (!isCancel && state.dragDistance < 6) {
        const rect = e.currentTarget.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const clickY = e.clientY - rect.top;

        let bestPin: GlobePin | null = null;
        let bestDist = PIN_HIT_RADIUS_PX;

        for (let i = 0; i < state.projectedPins.length; i++) {
          const item = state.projectedPins[i];
          if (item.pin.kind !== "airport") continue;
          const dist = Math.hypot(item.x - clickX, item.y - clickY);
          if (dist <= bestDist) {
            bestDist = dist;
            bestPin = item.pin;
          }
        }

        if (bestPin) {
          focusAndTogglePin(bestPin);
        }
      }
    },
    [focusAndTogglePin]
  );

  const handleYearChange = useCallback(
    (year: number | "all") => {
      setSelectedYear(year);
      if (selectedPinId !== null || selectedCountryCode !== null) {
        setSelectedPinId(null);
        setSelectedCountryCode(null);
        onHighlightTripIds?.(null);
      }
    },
    [selectedPinId, selectedCountryCode, onHighlightTripIds]
  );

  const handleExportPng = useCallback(() => {
    if (typeof document === "undefined") return;

    const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;
    const exportCanvas = document.createElement("canvas");
    const exportW = 1080;
    const exportH = 1280;
    exportCanvas.width = exportW;
    exportCanvas.height = exportH;

    const ctx = exportCanvas.getContext("2d");
    if (!ctx) return;

    // Background & card frame
    ctx.fillStyle = palette.exportBg;
    ctx.fillRect(0, 0, exportW, exportH);

    const pad = 48;
    const cardW = exportW - pad * 2;
    const cardH = exportH - pad * 2;
    ctx.fillStyle = palette.exportCardBg;
    ctx.strokeStyle = palette.exportBorder;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect?.(pad, pad, cardW, cardH, 36);
    if (!ctx.roundRect) {
      ctx.rect(pad, pad, cardW, cardH);
    }
    ctx.fill();
    ctx.stroke();

    // Header
    ctx.fillStyle = palette.exportInk;
    ctx.font =
      '800 38px -apple-system, BlinkMacSystemFont, "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(t("globeTitle"), pad + 44, pad + 42);

    ctx.fillStyle = palette.exportMuted;
    ctx.font =
      '600 22px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
    const yearBadge =
      selectedYear === "all"
        ? `GO TRAVEL · ${t("globeYearAll")}`
        : `GO TRAVEL · ${selectedYear}`;
    ctx.fillText(yearBadge, pad + 44, pad + 92);

    // High-DPI globe render centered inside card (2x scale for crisp badges & arcs)
    ctx.save();
    ctx.scale(2, 2);
    drawGlobeScene({
      ctx,
      width: exportW / 2,
      height: exportH / 2,
      yaw: animRef.current.yaw,
      pitch: animRef.current.pitch,
      footprint,
      selectedPinId,
      selectedTripIds,
      isDark,
      cx: exportW / 4,
      cy: (pad + 510) / 2,
      radius: 170,
    });
    ctx.restore();

    // Footer passport stats strip
    const statItems = [
      { label: t("globeStatTrips"), value: String(footprint.stats.totalTrips) },
      { label: t("globeStatFlights"), value: String(footprint.stats.totalFlights) },
      {
        label: t("globeStatDistance"),
        value: `${footprint.stats.totalDistanceKm.toLocaleString()} km`,
      },
      {
        label: t("globeStatCountriesAirports"),
        value: t("globeCountriesAirportsValue")
          .replace("{countries}", String(footprint.stats.totalCountries ?? 0))
          .replace("{airports}", String(footprint.stats.totalAirports)),
      },
    ];

    const colW = (cardW - 88) / 4;
    const statsTop = pad + cardH - 165;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    statItems.forEach((stat, idx) => {
      const sx = pad + 44 + idx * colW;
      ctx.fillStyle = palette.exportMuted;
      ctx.font =
        '600 18px -apple-system, BlinkMacSystemFont, "Plus Jakarta Sans", sans-serif';
      ctx.fillText(stat.label, sx, statsTop, colW - 12);

      ctx.fillStyle = palette.exportInk;
      ctx.font =
        '800 32px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(stat.value, sx, statsTop + 34, colW - 12);
    });

    const dataUrl = exportCanvas.toDataURL("image/png");
    const link = document.createElement("a");
    const suffix = selectedYear === "all" ? "all" : String(selectedYear);
    link.download = `gotravel-footprint-${suffix}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setExportSaved(true);
    if (exportTimerRef.current) clearTimeout(exportTimerRef.current);
    exportTimerRef.current = setTimeout(() => {
      setExportSaved(false);
    }, 2000);
  }, [isDark, selectedYear, footprint, selectedPinId, selectedTripIds, t]);

  const earthLapsFormatted = useMemo(() => {
    const laps = footprint.stats.earthLaps;
    if (laps <= 0) return "0.0";
    return laps < 1 ? laps.toFixed(2) : laps.toFixed(1);
  }, [footprint.stats.earthLaps]);

  const visitedCountries = useMemo(
    () => footprint.countries ?? [],
    [footprint.countries]
  );

  const countriesAirportsSummary = useMemo(
    () =>
      t("globeCountriesAirportsValue")
        .replace("{countries}", String(footprint.stats.totalCountries ?? 0))
        .replace("{airports}", String(footprint.stats.totalAirports)),
    [t, footprint.stats.totalCountries, footprint.stats.totalAirports]
  );

  const readyToStampCount = useMemo(() => {
    void stampRevision;
    void isPassportOpen;
    return extractPassportStamps(trips).filter((s) => s.status === "ready")
      .length;
  }, [trips, stampRevision, isPassportOpen]);

  return (
    <section
      aria-label={t("globeTitle")}
      data-testid="travel-globe-card"
      className="ios27-card rounded-[28px] border border-black/[0.06] dark:border-white/[0.10]"
    >
      {/* Compact Header */}
      <div className="px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2.5 border-b border-black/[0.05] dark:border-white/[0.07]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-ns-blue/12 text-ns-blue flex items-center justify-center shrink-0">
            <Globe2 size={18} />
          </div>
          <h3 className="font-extrabold text-sm sm:text-base tracking-tight text-[#1A1D23] dark:text-[#ECEFF4] truncate">
            {t("globeTitle")}
          </h3>
          <InfoTip
            text={t("globeInfoTip")}
            align="left"
            ariaLabel={t("globeTitle")}
            testId="globe-infotip"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap max-w-full">
          {/* Year Filter Pills */}
          {footprint.stats.availableYears.length > 0 && (
            <div
              role="group"
              aria-label={language === "zh" ? "年份篩選" : "Filter by year"}
              className="flex flex-nowrap items-center gap-1 p-1 rounded-2xl bg-[#F0F2F5] dark:bg-[#1B1F2A] border border-black/[0.05] dark:border-white/[0.08] overflow-x-auto no-scrollbar max-w-full"
            >
              <button
                type="button"
                data-testid="globe-year-all"
                onClick={() => handleYearChange("all")}
                className={`h-7 px-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedYear === "all"
                    ? "bg-white dark:bg-white/[0.16] text-[#1A1D23] dark:text-[#ECEFF4] shadow-sm"
                    : "text-[#68707D] dark:text-[#8B93A1] hover:text-[#1A1D23] dark:hover:text-[#ECEFF4]"
                }`}
              >
                {t("globeYearAll")}
              </button>
              {footprint.stats.availableYears.map((year) => (
                <button
                  key={year}
                  type="button"
                  data-testid={`globe-year-${year}`}
                  onClick={() => handleYearChange(year)}
                  className={`h-7 px-2.5 rounded-xl text-xs font-bold font-mono tabular-nums transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedYear === year
                      ? "bg-white dark:bg-white/[0.16] text-[#1A1D23] dark:text-[#ECEFF4] shadow-sm"
                      : "text-[#68707D] dark:text-[#8B93A1] hover:text-[#1A1D23] dark:hover:text-[#ECEFF4]"
                  }`}
                >
                  {year}
                </button>
              ))}
            </div>
          )}

          {/* Digital Passport Modal Trigger */}
          <button
            type="button"
            data-testid="globe-passport-btn"
            onClick={() => setIsPassportOpen(true)}
            aria-label={t("globePassportBtn")}
            title={t("globePassportBtn")}
            className={`h-9 ${
              readyToStampCount > 0 ? "w-auto px-2.5" : "w-9"
            } sm:w-auto sm:px-3.5 rounded-2xl bg-ns-blue/12 hover:bg-ns-blue/20 border border-ns-blue/25 text-ns-blue text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer`}
          >
            <BookMarked size={14} className="shrink-0" />
            <span className="hidden sm:inline">{t("globePassportBtn")}</span>
            {readyToStampCount > 0 && (
              <span
                data-testid="globe-passport-ready-badge"
                className="min-w-[18px] h-[18px] px-1 rounded-full bg-ns-amber/15 text-ns-amber text-[10px] font-mono font-extrabold inline-flex items-center justify-center leading-none tabular-nums"
              >
                {readyToStampCount}
              </span>
            )}
          </button>

          {/* Export High-DPI PNG Button */}
          <button
            type="button"
            data-testid="globe-export-png-btn"
            onClick={handleExportPng}
            aria-label={t("globeExportPng")}
            title={t("globeExportPng")}
            className="h-9 w-9 sm:w-auto sm:px-3.5 rounded-2xl bg-white/80 dark:bg-white/[0.06] hover:bg-[#F0F2F5] dark:hover:bg-white/[0.12] border border-black/[0.07] dark:border-white/[0.10] text-[#1A1D23] dark:text-[#ECEFF4] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer"
          >
            {exportSaved ? (
              <Check size={14} className="text-ns-green shrink-0" />
            ) : (
              <Download size={14} className="text-ns-blue shrink-0" />
            )}
            <span className="hidden sm:inline">
              {exportSaved ? t("globeExportSuccess") : t("globeExportPng")}
            </span>
          </button>

          {/* Collapse / Expand Toggle */}
          <button
            type="button"
            data-testid="globe-collapse-btn"
            onClick={() => setIsCollapsed((prev) => !prev)}
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? t("globeExpand") : t("globeCollapse")}
            title={isCollapsed ? t("globeExpand") : t("globeCollapse")}
            className="h-9 w-9 rounded-2xl bg-white/80 dark:bg-white/[0.06] hover:bg-[#F0F2F5] dark:hover:bg-white/[0.12] border border-black/[0.07] dark:border-white/[0.10] text-[#68707D] dark:text-[#8B93A1] hover:text-[#1A1D23] dark:hover:text-[#ECEFF4] inline-flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer"
          >
            {isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
          </button>
        </div>
      </div>

      {/* Collapsible Body */}
      {!isCollapsed && (
        <div
          data-testid="travel-globe-body"
          className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
        >
          {/* Left: Interactive 3D Canvas Globe */}
          <div className="lg:col-span-5 flex items-center justify-center">
            <div
              ref={canvasContainerRef}
              className="relative w-full max-w-[320px] aspect-square h-[280px] sm:h-[320px] mx-auto flex items-center justify-center select-none"
            >
              <canvas
                ref={canvasRef}
                data-testid="travel-globe-canvas"
                role="img"
                aria-label={t("globeCanvasAriaLabel")}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={(e) => handlePointerEnd(e, false)}
                onPointerCancel={(e) => handlePointerEnd(e, true)}
                className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
              />
            </div>
          </div>

          {/* Right: Passport Stats & Quick Focus Chips (Countries + Airports ONLY) */}
          <div className="lg:col-span-7 flex flex-col gap-4 min-w-0">
            {/* 4 Crisp Passport Stat Tiles */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              {/* Trips Count */}
              <div
                data-testid="globe-stat-trips"
                className="ios27-subcard rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-2"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#68707D] dark:text-[#8B93A1]">
                  <span className="w-6 h-6 rounded-lg bg-ns-blue/12 text-ns-blue flex items-center justify-center shrink-0">
                    <Compass size={13} />
                  </span>
                  <span className="truncate">{t("globeStatTrips")}</span>
                </div>
                <div className="text-2xl sm:text-3xl font-mono font-extrabold tracking-tight text-[#1A1D23] dark:text-[#ECEFF4] tabular-nums">
                  {footprint.stats.totalTrips}
                </div>
              </div>

              {/* Flight Legs Count */}
              <div
                data-testid="globe-stat-flights"
                className="ios27-subcard rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-2"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#68707D] dark:text-[#8B93A1]">
                  <span className="w-6 h-6 rounded-lg bg-ns-indigo/12 text-ns-indigo flex items-center justify-center shrink-0">
                    <Plane size={13} />
                  </span>
                  <span className="truncate">{t("globeStatFlights")}</span>
                </div>
                <div className="text-2xl sm:text-3xl font-mono font-extrabold tracking-tight text-[#1A1D23] dark:text-[#ECEFF4] tabular-nums">
                  {footprint.stats.totalFlights}
                </div>
              </div>

              {/* Total Distance km + Earth Laps */}
              <div
                data-testid="globe-stat-distance"
                className="ios27-subcard rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-1.5"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#68707D] dark:text-[#8B93A1]">
                  <span className="w-6 h-6 rounded-lg bg-ns-amber/12 text-ns-amber flex items-center justify-center shrink-0">
                    <Route size={13} />
                  </span>
                  <span className="truncate">{t("globeStatDistance")}</span>
                </div>
                <div className="flex items-baseline gap-1 flex-wrap">
                  <span className="text-xl sm:text-3xl font-mono font-extrabold tracking-tight text-[#1A1D23] dark:text-[#ECEFF4] tabular-nums">
                    {footprint.stats.totalDistanceKm.toLocaleString()}
                  </span>
                  <span className="text-xs font-mono font-bold text-[#68707D] dark:text-[#8B93A1]">
                    km
                  </span>
                </div>
                <div className="text-[11px] font-semibold text-[#68707D] dark:text-[#8B93A1] tabular-nums">
                  {t("globeEarthLaps").replace("{laps}", earthLapsFormatted)}
                </div>
              </div>

              {/* Visited Countries / Airports */}
              <div
                data-testid="globe-stat-countries"
                className="ios27-subcard rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-2"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#68707D] dark:text-[#8B93A1]">
                  <span className="w-6 h-6 rounded-lg bg-ns-green/12 text-ns-green flex items-center justify-center shrink-0">
                    <Flag size={13} />
                  </span>
                  <span className="truncate">
                    {t("globeStatCountriesAirports")}
                  </span>
                </div>
                <div className="text-base sm:text-lg font-extrabold tracking-tight text-[#1A1D23] dark:text-[#ECEFF4] tabular-nums leading-snug">
                  {countriesAirportsSummary}
                </div>
              </div>
            </div>

            {/* Quick-Focus Chips: Country Flags + Airport IATA Codes ONLY */}
            {visitedCountries.length > 0 || airportPins.length > 0 ? (
              <div className="flex flex-col gap-3 min-w-0">
                {/* Group 1: Visited Countries (SVG Flags) */}
                {visitedCountries.length > 0 && (
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#68707D] dark:text-[#8B93A1]">
                        {t("globeCountriesTitle")}
                      </span>
                      <span className="text-[11px] font-mono font-semibold text-[#68707D] dark:text-[#8B93A1] tabular-nums">
                        {visitedCountries.length}
                      </span>
                    </div>
                    <div
                      data-testid="globe-country-chips"
                      className="flex flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar gap-1.5 pb-0.5"
                    >
                      {visitedCountries.map((country) => {
                        const isSelected = selectedCountryCode === country.code;
                        const label =
                          language === "zh" ? country.nameZh : country.nameEn;

                        return (
                          <button
                            key={country.code}
                            type="button"
                            data-testid={`globe-country-chip-${country.code}`}
                            onClick={() => focusAndToggleCountry(country)}
                            aria-pressed={isSelected}
                            title={
                              country.airportCodes.length > 0
                                ? `${label} (${country.airportCodes.join(", ")})`
                                : label
                            }
                            className={`h-8 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer border ${
                              isSelected
                                ? "bg-ns-green text-white border-ns-green"
                                : "bg-white/80 dark:bg-white/[0.06] hover:bg-[#F0F2F5] dark:hover:bg-white/[0.12] text-[#1A1D23] dark:text-[#ECEFF4] border-black/[0.07] dark:border-white/[0.10]"
                            }`}
                          >
                            <CountryFlag
                              code={country.code}
                              size="sm"
                              className="shrink-0"
                            />
                            <span>{label}</span>
                            {country.visitCount > 1 && (
                              <span
                                className={`text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded-full ${
                                  isSelected
                                    ? "bg-white/20 text-white"
                                    : "bg-black/[0.05] dark:bg-white/[0.10] text-[#68707D] dark:text-[#8B93A1]"
                                }`}
                              >
                                {country.visitCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Group 2: Visited Airports (IATA Codes) */}
                {airportPins.length > 0 && (
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#68707D] dark:text-[#8B93A1]">
                        {t("globeAirportsTitle")}
                      </span>
                      <span className="text-[11px] font-mono font-semibold text-[#68707D] dark:text-[#8B93A1] tabular-nums">
                        {airportPins.length}
                      </span>
                    </div>
                    <div
                      data-testid="globe-pin-chips"
                      className="flex flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar gap-1.5 pb-0.5"
                    >
                      {airportPins.map((pin) => {
                        const isSelected = pin.id === selectedPinId;
                        const chipLabel = pin.code || pin.label;

                        return (
                          <button
                            key={pin.id}
                            type="button"
                            data-testid={`globe-pin-chip-${pin.id}`}
                            onClick={() => focusAndTogglePin(pin)}
                            aria-pressed={isSelected}
                            title={pin.label}
                            className={`h-8 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer border ${
                              isSelected
                                ? "bg-ns-blue text-white border-ns-blue"
                                : "bg-white/80 dark:bg-white/[0.06] hover:bg-[#F0F2F5] dark:hover:bg-white/[0.12] text-[#1A1D23] dark:text-[#ECEFF4] border-black/[0.07] dark:border-white/[0.10]"
                            }`}
                          >
                            <Plane
                              size={12}
                              className={
                                isSelected
                                  ? "text-white shrink-0"
                                  : "text-ns-blue shrink-0"
                              }
                            />
                            <span className="font-mono">{chipLabel}</span>
                            {pin.visitCount > 1 && (
                              <span
                                className={`text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded-full ${
                                  isSelected
                                    ? "bg-white/20 text-white"
                                    : "bg-black/[0.05] dark:bg-white/[0.10] text-[#68707D] dark:text-[#8B93A1]"
                                }`}
                              >
                                {pin.visitCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="ios27-subcard rounded-2xl px-4 py-3 text-xs font-semibold text-[#68707D] dark:text-[#8B93A1]">
                {t("globeNoGeoData")}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Digital Passport Modal */}
      <PassportModal
        isOpen={isPassportOpen}
        onClose={() => setIsPassportOpen(false)}
        trips={trips}
        language={language}
        onSelectTrip={onSelectTrip}
        onStampsChange={() => setStampRevision((r) => r + 1)}
      />
    </section>
  );
};

export default TravelGlobeCard;
