import { FlightSegment, Trip } from "../../../types";
import { COUNTRY_META, getAirportCountry } from "../../flights/services/airportCoordsService";

export type PassportStampKind = "departure" | "arrival" | "transit";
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

interface InternalStampEntry {
  stamp: PassportStamp;
  timestampMs: number | null;
  orderIndex: number;
}

/**
 * Extracts chronologically sorted, strictly flight-driven passport stamps from trips.
 * Trips without flights produce 0 stamps; layover hubs emit "transit" stamps instead of false arrivals.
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
    const airportCode = (params.rawAirport || "").trim().toUpperCase();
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
        pushStamp({
          id: `${tripId}-${flightKey}-${dir}-dep-0-${(firstLeg.departureAirport || "").trim().toUpperCase()}`,
          kind: "departure",
          rawAirport: firstLeg.departureAirport,
          rawDateTime: firstLeg.departureTime,
          flightNumber: firstLeg.flightNumber,
          airline: firstLeg.airlineNameEn || firstLeg.airlineNameZh || firstLeg.airline || firstLeg.airlineID,
          tripId,
          tripName,
        });

        for (let i = 0; i < legs.length - 1; i++) {
          const arrivingLeg = legs[i];
          const departingLeg = legs[i + 1];
          const layoverAirport =
            (arrivingLeg.arrivalAirport || "").trim() ||
            (departingLeg.departureAirport || "").trim();
          const layoverDateTime = arrivingLeg.arrivalTime || departingLeg.departureTime;
          pushStamp({
            id: `${tripId}-${flightKey}-${dir}-tr-${i + 1}-${layoverAirport.toUpperCase()}`,
            kind: "transit",
            rawAirport: layoverAirport,
            rawDateTime: layoverDateTime,
            flightNumber: arrivingLeg.flightNumber || departingLeg.flightNumber,
            airline:
              arrivingLeg.airlineNameEn ||
              arrivingLeg.airlineNameZh ||
              arrivingLeg.airline ||
              arrivingLeg.airlineID,
            tripId,
            tripName,
          });
        }

        const lastLeg = legs[legs.length - 1];
        pushStamp({
          id: `${tripId}-${flightKey}-${dir}-arr-${legs.length}-${(lastLeg.arrivalAirport || "").trim().toUpperCase()}`,
          kind: "arrival",
          rawAirport: lastLeg.arrivalAirport,
          rawDateTime: lastLeg.arrivalTime,
          flightNumber: lastLeg.flightNumber,
          airline: lastLeg.airlineNameEn || lastLeg.airlineNameZh || lastLeg.airline || lastLeg.airlineID,
          tripId,
          tripName,
        });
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
