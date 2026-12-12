import { FlightSegment, Trip } from "../../../types";
import { COUNTRY_META, getAirportCountry } from "../../flights/services/airportCoordsService";

export const STAMPED_PASSPORT_STORAGE_KEY = "gotravel_stamped_passport_ids";

export type PassportStampKind = "departure" | "arrival" | "transit";
export type PassportStampStatus = "scheduled" | "ready" | "stamped";
export type PassportStampShape = "rect" | "oval" | "round" | "oct";
export type PassportStampTone = "blue" | "green" | "red" | "indigo";

export interface PassportStamp {
  id: string;
  kind: PassportStampKind;
  status: PassportStampStatus;
  airportCode: string;
  countryCode: string;
  countryNameZh: string;
  countryNameEn: string;
  date: string;
  endDate?: string;
  unlockDate: string;
  time?: string;
  flightNumber: string;
  airline?: string;
  tripId: string;
  tripName: string;
  isUnlocked: boolean;
  isStamped: boolean;
  shape: PassportStampShape;
  inkTone: PassportStampTone;
  rotationDeg: number;
}

const STAMP_SHAPES: readonly PassportStampShape[] = ["rect", "oval", "round", "oct"];

export function getManuallyStampedIds(): Set<string> {
  if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
    return new Set();
  }
  try {
    const raw = window.localStorage.getItem(STAMPED_PASSPORT_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === "string" && id.length > 0));
  } catch {
    return new Set();
  }
}

export function markStampAsStamped(stampId: string): Set<string> {
  const next = getManuallyStampedIds();
  const cleanId = stampId.trim();
  if (!cleanId) return next;
  next.add(cleanId);
  if (typeof window !== "undefined" && typeof window.localStorage !== "undefined") {
    try {
      window.localStorage.setItem(
        STAMPED_PASSPORT_STORAGE_KEY,
        JSON.stringify(Array.from(next))
      );
    } catch {
      // Ignore storage quota / private mode failures gracefully
    }
  }
  return next;
}

export function clearManuallyStampedIds(): void {
  if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
    return;
  }
  try {
    window.localStorage.removeItem(STAMPED_PASSPORT_STORAGE_KEY);
  } catch {
    // Ignore storage removal failures gracefully
  }
}

function hashStampId(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function getDeterministicStyle(
  id: string,
  kind: PassportStampKind
): { shape: PassportStampShape; inkTone: PassportStampTone; rotationDeg: number } {
  const hash = hashStampId(id);
  const shape = STAMP_SHAPES[hash % STAMP_SHAPES.length];

  let inkTone: PassportStampTone;
  if (kind === "transit") {
    inkTone = "indigo";
  } else if (kind === "departure") {
    inkTone = (hash >>> 2) % 2 === 0 ? "blue" : "indigo";
  } else {
    inkTone = (hash >>> 2) % 2 === 0 ? "green" : "red";
  }

  const rotationDeg = ((hash >>> 4) % 13) - 6; // -6 to +6 degrees
  return { shape, inkTone, rotationDeg };
}

function flattenSegments(segment: FlightSegment | undefined, depth = 0): FlightSegment[] {
  if (!segment || depth > 5) return [];
  if (segment.segments && segment.segments.length > 0) {
    return segment.segments.flatMap((sub) => flattenSegments(sub, depth + 1));
  }
  return [segment];
}

interface ParsedDateTime {
  date: string;
  time?: string;
  timestampMs: number | null;
}

function parseStampDateTime(raw?: string): ParsedDateTime {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return { date: "", timestampMs: null };
  }

  const match = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hasTime = match[4] !== undefined && match[5] !== undefined;
    const hour = hasTime ? Number(match[4]) : 0;
    const minute = hasTime ? Number(match[5]) : 0;
    const second = match[6] !== undefined ? Number(match[6]) : 0;

    const dateStr = `${match[1]}-${match[2]}-${match[3]}`;
    const timeStr = hasTime ? `${match[4]}:${match[5]}` : undefined;

    const hasExplicitZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
    if (hasExplicitZone) {
      const parsedMs = Date.parse(trimmed);
      if (Number.isFinite(parsedMs)) {
        return { date: dateStr, time: timeStr, timestampMs: parsedMs };
      }
    }

    const localDate = new Date(year, month - 1, day, hour, minute, second, 0);
    if (
      localDate.getFullYear() === year &&
      localDate.getMonth() === month - 1 &&
      localDate.getDate() === day
    ) {
      return { date: dateStr, time: timeStr, timestampMs: localDate.getTime() };
    }
  }

  const fallbackMs = Date.parse(trimmed);
  if (Number.isFinite(fallbackMs)) {
    const d = new Date(fallbackMs);
    const pad = (n: number) => String(n).padStart(2, "0");
    return {
      date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
      timestampMs: fallbackMs,
    };
  }

  return { date: trimmed, timestampMs: null };
}

function resolveCountryMeta(airportCode: string): {
  countryCode: string;
  countryNameZh: string;
  countryNameEn: string;
} {
  const countryCode = getAirportCountry(airportCode) ?? "XX";
  const meta = COUNTRY_META[countryCode];
  return {
    countryCode,
    countryNameZh: meta?.nameZh ?? airportCode,
    countryNameEn: meta?.nameEn ?? airportCode,
  };
}

function normalizeAirport(raw?: string): string {
  return (raw || "").trim().toUpperCase();
}

function getLegAirline(leg: FlightSegment): string | undefined {
  return leg.airlineNameEn || leg.airlineNameZh || leg.airline || leg.airlineID;
}

function resolveEarliestCountry(
  candidates: Array<{ flightIdx: number; country: string | null; timestampMs: number | null }>
): string | null {
  if (candidates.length === 0) {
    return null;
  }
  const sorted = [...candidates].sort((a, b) => {
    if (a.timestampMs !== null && b.timestampMs !== null) {
      if (a.timestampMs !== b.timestampMs) return a.timestampMs - b.timestampMs;
    } else if (a.timestampMs !== null) {
      return -1;
    } else if (b.timestampMs !== null) {
      return 1;
    }
    return a.flightIdx - b.flightIdx;
  });
  const known = sorted.find((c) => c.country !== null);
  return known?.country ?? null;
}

/**
 * Determines the trip's home country from the earliest/first outbound leg's first origin
 * airport, falling back to the inbound leg's final destination when no outbound leg exists.
 */
function resolveTripHomeCountry(flights: Trip["flights"]): string | null {
  const safeFlights = flights ?? [];
  const outboundCandidates: Array<{
    flightIdx: number;
    country: string | null;
    timestampMs: number | null;
  }> = [];
  const inboundCandidates: Array<{
    flightIdx: number;
    country: string | null;
    timestampMs: number | null;
  }> = [];

  safeFlights.forEach((flight, flightIdx) => {
    const outLegs = flattenSegments(flight.outbound);
    if (outLegs.length > 0) {
      const originCode = normalizeAirport(outLegs[0].departureAirport);
      if (originCode) {
        outboundCandidates.push({
          flightIdx,
          country: getAirportCountry(originCode),
          timestampMs: parseStampDateTime(outLegs[0].departureTime).timestampMs,
        });
      }
    }

    const inLegs = flattenSegments(flight.inbound);
    if (inLegs.length > 0) {
      const destCode = normalizeAirport(inLegs[inLegs.length - 1].arrivalAirport);
      if (destCode) {
        inboundCandidates.push({
          flightIdx,
          country: getAirportCountry(destCode),
          timestampMs: parseStampDateTime(inLegs[inLegs.length - 1].arrivalTime).timestampMs,
        });
      }
    }
  });

  if (outboundCandidates.length > 0) {
    return resolveEarliestCountry(outboundCandidates);
  }

  return resolveEarliestCountry(inboundCandidates);
}

interface AirportVisit {
  airportCode: string;
  role: PassportStampKind;
  parsed: ParsedDateTime;
  flightNumber: string;
  airline?: string;
  orderIndex: number;
}

interface InternalStampEntry {
  stamp: PassportStamp;
  timestampMs: number | null;
  orderIndex: number;
}

function compareVisitsChronologically(a: AirportVisit, b: AirportVisit): number {
  if (a.parsed.timestampMs !== null && b.parsed.timestampMs !== null) {
    if (a.parsed.timestampMs !== b.parsed.timestampMs) {
      return a.parsed.timestampMs - b.parsed.timestampMs;
    }
  } else if (a.parsed.timestampMs !== null) {
    return -1;
  } else if (b.parsed.timestampMs !== null) {
    return 1;
  }
  return a.orderIndex - b.orderIndex;
}

/**
 * Extracts chronologically sorted, per-trip deduplicated foreign airport passport stamps
 * (including foreign layovers, excluding home-country airports and domestic legs/transfers)
 * with a 3-state tap-to-stamp lifecycle (`scheduled` -> `ready` -> `stamped`).
 */
export function extractPassportStamps(
  trips: Trip[],
  now: Date = new Date(),
  stampedIds?: Set<string>
): PassportStamp[] {
  const safeTrips = Array.isArray(trips) ? trips : [];
  const nowMs = Number.isFinite(now.getTime()) ? now.getTime() : Date.now();
  const resolvedStampedIds = stampedIds ?? getManuallyStampedIds();
  const entries: InternalStampEntry[] = [];
  let orderCounter = 0;

  for (const trip of safeTrips) {
    const tripId = trip.id;
    const tripName = (trip.name || trip.destination || trip.id || "Trip").trim();
    const flights = trip.flights ?? [];
    if (flights.length === 0) continue;

    const homeCountry = resolveTripHomeCountry(flights);
    const visitsByAirport = new Map<string, AirportVisit[]>();

    const recordVisit = (
      rawAirport: string | undefined,
      role: PassportStampKind,
      rawDateTime: string | undefined,
      rawFlightNumber: string | undefined,
      airline: string | undefined
    ) => {
      const airportCode = normalizeAirport(rawAirport);
      if (!airportCode) return;

      const country = getAirportCountry(airportCode);
      if (homeCountry !== null && country === homeCountry) {
        return;
      }

      const parsed = parseStampDateTime(rawDateTime);
      const visit: AirportVisit = {
        airportCode,
        role,
        parsed,
        flightNumber: (rawFlightNumber || "").trim(),
        airline: (airline || "").trim() || undefined,
        orderIndex: orderCounter++,
      };

      const existing = visitsByAirport.get(airportCode);
      if (existing) {
        existing.push(visit);
      } else {
        visitsByAirport.set(airportCode, [visit]);
      }
    };

    for (const flight of flights) {
      const directions: Array<FlightSegment | undefined> = [
        flight.outbound,
        flight.inbound,
      ];

      for (const root of directions) {
        const legs = flattenSegments(root);
        if (legs.length === 0) continue;

        const firstOrigin = normalizeAirport(legs[0].departureAirport);
        const lastDest = normalizeAirport(legs[legs.length - 1].arrivalAirport);
        const originCountry = firstOrigin ? getAirportCountry(firstOrigin) : null;
        const destCountry = lastDest ? getAirportCountry(lastDest) : null;

        const isPureHomeDomestic =
          originCountry !== null &&
          destCountry !== null &&
          originCountry === destCountry &&
          (homeCountry === null || originCountry === homeCountry) &&
          legs.every((leg) => {
            const c1 = getAirportCountry(normalizeAirport(leg.departureAirport));
            const c2 = getAirportCountry(normalizeAirport(leg.arrivalAirport));
            return c1 === originCountry && c2 === originCountry;
          });

        if (isPureHomeDomestic || (firstOrigin !== "" && firstOrigin === lastDest && legs.length === 1)) {
          continue;
        }

        legs.forEach((leg, legIdx) => {
          const isFirstLeg = legIdx === 0;
          const isLastLeg = legIdx === legs.length - 1;
          const airline = getLegAirline(leg);

          recordVisit(
            leg.departureAirport,
            isFirstLeg ? "departure" : "transit",
            leg.departureTime,
            leg.flightNumber,
            airline
          );

          recordVisit(
            leg.arrivalAirport,
            isLastLeg ? "arrival" : "transit",
            leg.arrivalTime,
            leg.flightNumber,
            airline
          );
        });
      }
    }

    for (const [airportCode, visits] of visitsByAirport.entries()) {
      const chronological = [...visits].sort(compareVisitsChronologically);
      const primary = chronological[0];
      const latest = chronological[chronological.length - 1];

      const hasArrival = visits.some((v) => v.role === "arrival");
      const hasDeparture = visits.some((v) => v.role === "departure");
      const kind: PassportStampKind = hasArrival
        ? "arrival"
        : hasDeparture
          ? "departure"
          : "transit";

      const id = `${tripId}-${airportCode}`;
      const { countryCode, countryNameZh, countryNameEn } = resolveCountryMeta(airportCode);
      const unlockDate = primary.parsed.date;
      const endDate =
        latest.parsed.date && latest.parsed.date !== primary.parsed.date
          ? latest.parsed.date
          : undefined;

      const isUnlocked =
        primary.parsed.timestampMs !== null && primary.parsed.timestampMs <= nowMs;
      const status: PassportStampStatus = !isUnlocked
        ? "scheduled"
        : resolvedStampedIds.has(id)
          ? "stamped"
          : "ready";
      const isStamped = status === "stamped";
      const style = getDeterministicStyle(id, kind);

      entries.push({
        stamp: {
          id,
          kind,
          status,
          airportCode,
          countryCode,
          countryNameZh,
          countryNameEn,
          date: primary.parsed.date,
          ...(endDate ? { endDate } : {}),
          unlockDate,
          ...(primary.parsed.time ? { time: primary.parsed.time } : {}),
          flightNumber: primary.flightNumber,
          ...(primary.airline ? { airline: primary.airline } : {}),
          tripId,
          tripName,
          isUnlocked,
          isStamped,
          shape: style.shape,
          inkTone: style.inkTone,
          rotationDeg: style.rotationDeg,
        },
        timestampMs: primary.parsed.timestampMs,
        orderIndex: primary.orderIndex,
      });
    }
  }

  entries.sort((a, b) => {
    if (a.timestampMs !== null && b.timestampMs !== null) {
      if (a.timestampMs !== b.timestampMs) return a.timestampMs - b.timestampMs;
    } else if (a.timestampMs !== null) {
      return -1;
    } else if (b.timestampMs !== null) {
      return 1;
    }
    return a.orderIndex - b.orderIndex;
  });

  return entries.map((entry) => entry.stamp);
}
