import { FlightSegment, Trip } from "../../../types";
import { COUNTRY_META, getAirportCountry } from "../../flights/services/airportCoordsService";

export type PassportStampKind = "departure" | "arrival";
export type PassportStampShape = "rect" | "oval" | "round" | "oct";
export type PassportStampTone = "blue" | "green" | "red" | "indigo";

export interface PassportStamp {
  id: string;
  kind: PassportStampKind;
  airportCode: string;
  countryCode: string;
  countryNameZh: string;
  countryNameEn: string;
  date: string;
  time?: string;
  flightNumber: string;
  airline?: string;
  tripId: string;
  tripName: string;
  isStamped: boolean;
  shape: PassportStampShape;
  inkTone: PassportStampTone;
  rotationDeg: number;
}

const STAMP_SHAPES: readonly PassportStampShape[] = ["rect", "oval", "round", "oct"];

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
  if (kind === "departure") {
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

interface HomeCountryResolution {
  homeCountry: string | null;
  earliestOutboundFlightIdx: number | null;
}

function resolveEarliestCountry(
  candidates: Array<{ flightIdx: number; country: string | null; timestampMs: number | null }>
): { earliestFlightIdx: number | null; country: string | null } {
  if (candidates.length === 0) {
    return { earliestFlightIdx: null, country: null };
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
  return {
    earliestFlightIdx: sorted[0].flightIdx,
    country: known?.country ?? null,
  };
}

/**
 * Determines the trip's home country from the earliest/first outbound leg's first origin
 * airport, falling back to the inbound leg's final destination when no outbound leg exists.
 */
function resolveTripHomeCountry(flights: Trip["flights"]): HomeCountryResolution {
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
    const resolved = resolveEarliestCountry(outboundCandidates);
    return {
      homeCountry: resolved.country,
      earliestOutboundFlightIdx: resolved.earliestFlightIdx,
    };
  }

  const resolvedInbound = resolveEarliestCountry(inboundCandidates);
  return {
    homeCountry: resolvedInbound.country,
    earliestOutboundFlightIdx: null,
  };
}

interface InternalStampEntry {
  stamp: PassportStamp;
  timestampMs: number | null;
  orderIndex: number;
}

/**
 * Extracts chronologically sorted, real-world immigration passport stamps from trips.
 * Excludes home-country departure/return, domestic flights, and airside transit layovers.
 */
export function extractPassportStamps(
  trips: Trip[],
  now: Date = new Date()
): PassportStamp[] {
  const safeTrips = Array.isArray(trips) ? trips : [];
  const nowMs = Number.isFinite(now.getTime()) ? now.getTime() : Date.now();
  const entries: InternalStampEntry[] = [];
  let orderCounter = 0;

  const pushStamp = (params: {
    id: string;
    kind: PassportStampKind;
    rawAirport: string;
    rawDateTime: string;
    flightNumber: string;
    airline?: string;
    tripId: string;
    tripName: string;
  }) => {
    const airportCode = normalizeAirport(params.rawAirport);
    if (!airportCode) return;

    const { countryCode, countryNameZh, countryNameEn } = resolveCountryMeta(airportCode);
    const parsed = parseStampDateTime(params.rawDateTime);
    const isStamped = parsed.timestampMs !== null && parsed.timestampMs <= nowMs;
    const style = getDeterministicStyle(params.id, params.kind);
    const cleanAirline = (params.airline || "").trim() || undefined;
    const cleanFlightNum = (params.flightNumber || "").trim();

    entries.push({
      stamp: {
        id: params.id,
        kind: params.kind,
        airportCode,
        countryCode,
        countryNameZh,
        countryNameEn,
        date: parsed.date,
        ...(parsed.time ? { time: parsed.time } : {}),
        flightNumber: cleanFlightNum,
        ...(cleanAirline ? { airline: cleanAirline } : {}),
        tripId: params.tripId,
        tripName: params.tripName,
        isStamped,
        shape: style.shape,
        inkTone: style.inkTone,
        rotationDeg: style.rotationDeg,
      },
      timestampMs: parsed.timestampMs,
      orderIndex: orderCounter++,
    });
  };

  for (const trip of safeTrips) {
    const tripId = trip.id;
    const tripName = (trip.name || trip.destination || trip.id || "Trip").trim();
    const flights = trip.flights ?? [];
    if (flights.length === 0) continue;

    const { homeCountry, earliestOutboundFlightIdx } = resolveTripHomeCountry(flights);

    flights.forEach((flight, flightIdx) => {
      const flightKey = flight.id || `f${flightIdx}`;
      const directions: Array<{ dir: "out" | "in"; root?: FlightSegment }> = [
        { dir: "out", root: flight.outbound },
        { dir: "in", root: flight.inbound },
      ];

      for (const { dir, root } of directions) {
        const legs = flattenSegments(root);
        if (legs.length === 0) continue;

        const firstLeg = legs[0];
        const lastLeg = legs[legs.length - 1];
        const originCode = normalizeAirport(firstLeg.departureAirport);
        const destCode = normalizeAirport(lastLeg.arrivalAirport);
        const originCountry = originCode ? getAirportCountry(originCode) : null;
        const destCountry = destCode ? getAirportCountry(destCode) : null;

        const isDomestic =
          (originCountry && destCountry && originCountry === destCountry) ||
          (originCode !== "" && originCode === destCode);
        if (isDomestic) continue;

        const shouldStampDeparture =
          dir === "out"
            ? originCode !== "" &&
              flightIdx !== earliestOutboundFlightIdx &&
              originCountry !== null &&
              homeCountry !== null &&
              originCountry !== homeCountry
            : originCode !== "" && originCountry !== homeCountry;

        if (shouldStampDeparture) {
          pushStamp({
            id: `${tripId}-${flightKey}-${dir}-dep-0-${originCode}`,
            kind: "departure",
            rawAirport: originCode,
            rawDateTime: firstLeg.departureTime,
            flightNumber: firstLeg.flightNumber,
            airline: getLegAirline(firstLeg),
            tripId,
            tripName,
          });
        }

        const shouldStampArrival =
          dir === "out"
            ? destCode !== "" && destCountry !== homeCountry
            : destCode !== "" && destCountry !== null && destCountry !== homeCountry;

        if (shouldStampArrival) {
          pushStamp({
            id: `${tripId}-${flightKey}-${dir}-arr-${legs.length}-${destCode}`,
            kind: "arrival",
            rawAirport: destCode,
            rawDateTime: lastLeg.arrivalTime,
            flightNumber: lastLeg.flightNumber,
            airline: getLegAirline(lastLeg),
            tripId,
            tripName,
          });
        }
      }
    });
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
