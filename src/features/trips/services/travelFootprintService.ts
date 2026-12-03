import { FlightSegment, Trip } from "../../../types";
import {
  COUNTRY_META,
  getAirportCoords,
  getAirportCountry,
  inferCountryFromDestination,
} from "../../flights/services/airportCoordsService";

export interface GlobePin {
  id: string;
  label: string;
  code?: string;
  lat: number;
  lng: number;
  kind: "airport" | "place";
  tripIds: string[];
  tripNames: string[];
  visitCount: number;
}

export interface VisitedCountry {
  code: string;
  nameZh: string;
  nameEn: string;
  lat: number;
  lng: number;
  airportCodes: string[];
  tripIds: string[];
  tripNames: string[];
  visitCount: number;
}

export interface GlobeFlightArc {
  id: string;
  fromCode: string;
  toCode: string;
  fromLat: number;
  fromLng: number;
  toLat: number;
  toLng: number;
  distanceKm: number;
  flightCount: number;
  tripIds: string[];
  tripNames: string[];
}

export interface TravelFootprintStats {
  totalTrips: number;
  totalFlights: number;
  totalDistanceKm: number;
  earthLaps: number;
  totalAirports: number;
  totalPlaces: number;
  totalCountries: number;
  availableYears: number[];
}

export interface TravelFootprintData {
  pins: GlobePin[];
  arcs: GlobeFlightArc[];
  countries: VisitedCountry[];
  stats: TravelFootprintStats;
}

const EARTH_RADIUS_KM = 6371;
const EARTH_CIRCUMFERENCE_KM = 40075;
const PLACE_CLUSTER_RADIUS_KM = 35;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Computes great-circle distance in kilometers between two WGS-84 coordinates.
 */
export function calculateHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return 0;
  }

  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLng = (lng2 - lng1) * DEG_TO_RAD;
  const rLat1 = lat1 * DEG_TO_RAD;
  const rLat2 = lat2 * DEG_TO_RAD;

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);
  const a =
    sinHalfLat * sinHalfLat +
    Math.cos(rLat1) * Math.cos(rLat2) * sinHalfLng * sinHalfLng;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));

  return EARTH_RADIUS_KM * c;
}

/**
 * Converts geographic coordinates (degrees) to a 3D Cartesian point.
 * At (lat=0, lng=0): [0, 0, +radius] facing the viewer; +x is East, +y is North.
 */
export function latLngToVec3(
  lat: number,
  lng: number,
  radius = 1
): [number, number, number] {
  const phi = lat * DEG_TO_RAD;
  const lambda = lng * DEG_TO_RAD;
  const cosLat = Math.cos(phi);

  const x = radius * cosLat * Math.sin(lambda);
  const y = radius * Math.sin(phi);
  const z = radius * cosLat * Math.cos(lambda);

  return [x, y, z];
}

/**
 * Projects a WGS-84 point onto a 2D canvas using 3D orthographic projection.
 * yawRad/pitchRad represent the globe's center longitude/latitude in radians.
 */
export function projectOrthographic(
  lat: number,
  lng: number,
  yawRad: number,
  pitchRad: number,
  radius: number,
  cx: number,
  cy: number
): { x: number; y: number; z: number; visible: boolean } {
  const [x0, y0, z0] = latLngToVec3(lat, lng, radius);

  const cosYaw = Math.cos(yawRad);
  const sinYaw = Math.sin(yawRad);
  const x1 = x0 * cosYaw - z0 * sinYaw;
  const z1 = x0 * sinYaw + z0 * cosYaw;

  const cosPitch = Math.cos(pitchRad);
  const sinPitch = Math.sin(pitchRad);
  const y2 = y0 * cosPitch - z1 * sinPitch;
  const z2 = y0 * sinPitch + z1 * cosPitch;

  return {
    x: cx + x1,
    y: cy - y2,
    z: z2,
    visible: z2 >= 0,
  };
}

/**
 * Samples a spherical slerp great-circle arc with smooth sinusoidal altitude lift.
 */
export function sampleGreatCircleArc3D(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  steps = 32,
  peakAltitude?: number
): Array<{ lat: number; lng: number; altitude: number }> {
  const count = Math.max(2, Math.floor(steps));
  const v0 = latLngToVec3(fromLat, fromLng, 1);
  const v1 = latLngToVec3(toLat, toLng, 1);

  const dot = Math.max(
    -1,
    Math.min(1, v0[0] * v1[0] + v0[1] * v1[1] + v0[2] * v1[2])
  );
  const omega = Math.acos(dot);

  if (omega < 1e-6) {
    const points: Array<{ lat: number; lng: number; altitude: number }> = [];
    for (let i = 0; i <= count; i++) {
      points.push({ lat: fromLat, lng: fromLng, altitude: 0 });
    }
    return points;
  }

  const resolvedPeak =
    peakAltitude !== undefined
      ? peakAltitude
      : Math.min(0.22, Math.max(0.05, omega * 0.16));

  // If endpoints are nearly antipodal, choose an orthogonal axis so slerp stays well-defined.
  const sinOmega = Math.sin(omega);
  let ortho: [number, number, number] | null = null;
  if (Math.abs(sinOmega) < 1e-4) {
    const ref: [number, number, number] =
      Math.abs(v0[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const cx = v0[1] * ref[2] - v0[2] * ref[1];
    const cy = v0[2] * ref[0] - v0[0] * ref[2];
    const cz = v0[0] * ref[1] - v0[1] * ref[0];
    const len = Math.hypot(cx, cy, cz) || 1;
    ortho = [cx / len, cy / len, cz / len];
  }

  const samples: Array<{ lat: number; lng: number; altitude: number }> = [];

  for (let i = 0; i <= count; i++) {
    const t = i / count;
    let vx: number;
    let vy: number;
    let vz: number;

    if (ortho) {
      const angle = t * Math.PI;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      vx = v0[0] * cosA + ortho[0] * sinA;
      vy = v0[1] * cosA + ortho[1] * sinA;
      vz = v0[2] * cosA + ortho[2] * sinA;
    } else {
      const s0 = Math.sin((1 - t) * omega) / sinOmega;
      const s1 = Math.sin(t * omega) / sinOmega;
      vx = s0 * v0[0] + s1 * v1[0];
      vy = s0 * v0[1] + s1 * v1[1];
      vz = s0 * v0[2] + s1 * v1[2];
    }

    const norm = Math.hypot(vx, vy, vz) || 1;
    const lat = Math.asin(Math.max(-1, Math.min(1, vy / norm))) * RAD_TO_DEG;
    const lng = Math.atan2(vx, vz) * RAD_TO_DEG;
    const altitude =
      i === 0 || i === count ? 0 : resolvedPeak * Math.sin(Math.PI * t);

    samples.push({ lat, lng, altitude });
  }

  return samples;
}

function extractYearFromDate(dateStr?: string): number | null {
  if (!dateStr) return null;
  const match = dateStr.trim().match(/^(\d{4})/);
  if (!match) return null;
  const year = Number(match[1]);
  return Number.isInteger(year) && year >= 1900 && year <= 2100 ? year : null;
}

function tripMatchesYear(trip: Trip, targetYear: number): boolean {
  const startYear = extractYearFromDate(trip.startDate);
  const endYear = extractYearFromDate(trip.endDate);

  if (startYear !== null && endYear !== null) {
    const minYear = Math.min(startYear, endYear);
    const maxYear = Math.max(startYear, endYear);
    return targetYear >= minYear && targetYear <= maxYear;
  }

  return startYear === targetYear || endYear === targetYear;
}

function expandFlightSegments(
  segment: FlightSegment | undefined,
  depth = 0
): FlightSegment[] {
  if (!segment || depth > 5) return [];
  if (segment.segments && segment.segments.length > 0) {
    return segment.segments.flatMap((sub) =>
      expandFlightSegments(sub, depth + 1)
    );
  }
  return [segment];
}

function parseValidCoordPair(
  rawLat: unknown,
  rawLng: unknown
): { lat: number; lng: number } | null {
  if (
    rawLat == null ||
    rawLng == null ||
    rawLat === "" ||
    rawLng === ""
  ) {
    return null;
  }

  const lat = typeof rawLat === "number" ? rawLat : Number(rawLat);
  const lng = typeof rawLng === "number" ? rawLng : Number(rawLng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  // Reject (0, 0) Null Island sentinel coordinates.
  if (Math.abs(lat) < 1e-6 && Math.abs(lng) < 1e-6) return null;

  return { lat, lng };
}

function appendTripRef(
  tripIds: string[],
  tripNames: string[],
  tripId: string,
  tripName: string
): void {
  if (!tripIds.includes(tripId)) {
    tripIds.push(tripId);
  }
  if (!tripNames.includes(tripName)) {
    tripNames.push(tripName);
  }
}

/**
 * Aggregates trips into deduplicated airport/place pins, great-circle flight arcs,
 * distance statistics, and available years for the 3D Travel Globe.
 */
export function aggregateTravelFootprint(
  trips: Trip[],
  yearFilter: number | "all" = "all"
): TravelFootprintData {
  const safeTrips = Array.isArray(trips) ? trips : [];

  const yearSet = new Set<number>();
  for (const trip of safeTrips) {
    const startYear = extractYearFromDate(trip.startDate);
    const endYear = extractYearFromDate(trip.endDate);
    if (startYear !== null) yearSet.add(startYear);
    if (endYear !== null) yearSet.add(endYear);
  }
  const availableYears = Array.from(yearSet).sort((a, b) => b - a);

  const filteredTrips =
    typeof yearFilter === "number" && Number.isFinite(yearFilter)
      ? safeTrips.filter((trip) => tripMatchesYear(trip, yearFilter))
      : safeTrips;

  const airportMap = new Map<string, GlobePin>();
  const arcMap = new Map<string, GlobeFlightArc>();
  const countryMap = new Map<string, VisitedCountry>();
  const placeClusters: GlobePin[] = [];

  let totalFlights = 0;
  let rawTotalDistanceKm = 0;

  const touchAirport = (
    code: string,
    lat: number,
    lng: number,
    tripId: string,
    tripName: string
  ) => {
    const existing = airportMap.get(code);
    if (existing) {
      existing.visitCount += 1;
      appendTripRef(existing.tripIds, existing.tripNames, tripId, tripName);
      return;
    }
    airportMap.set(code, {
      id: `airport-${code}`,
      label: code,
      code,
      lat,
      lng,
      kind: "airport",
      tripIds: [tripId],
      tripNames: [tripName],
      visitCount: 1,
    });
  };

  const touchCountry = (
    countryCode: string,
    airportCode: string | undefined,
    fallbackCoords: { lat: number; lng: number } | undefined,
    tripId: string,
    tripName: string
  ) => {
    const existing = countryMap.get(countryCode);
    if (existing) {
      existing.visitCount += 1;
      if (airportCode && !existing.airportCodes.includes(airportCode)) {
        existing.airportCodes.push(airportCode);
      }
      appendTripRef(existing.tripIds, existing.tripNames, tripId, tripName);
      return;
    }

    const meta = COUNTRY_META[countryCode];
    countryMap.set(countryCode, {
      code: countryCode,
      nameZh: meta?.nameZh ?? countryCode,
      nameEn: meta?.nameEn ?? countryCode,
      lat: meta?.lat ?? fallbackCoords?.lat ?? 0,
      lng: meta?.lng ?? fallbackCoords?.lng ?? 0,
      airportCodes: airportCode ? [airportCode] : [],
      tripIds: [tripId],
      tripNames: [tripName],
      visitCount: 1,
    });
  };

  for (const trip of filteredTrips) {
    const tripId = trip.id;
    const tripName = (trip.name || trip.destination || trip.id || "Trip").trim();
    const tripFlights = trip.flights ?? [];

    for (const flight of tripFlights) {
      const legs = [
        ...expandFlightSegments(flight.outbound),
        ...expandFlightSegments(flight.inbound),
      ];

      for (const leg of legs) {
        const fromCode = (leg.departureAirport || "").trim().toUpperCase();
        const toCode = (leg.arrivalAirport || "").trim().toUpperCase();
        const fromCoords = getAirportCoords(fromCode);
        const toCoords = getAirportCoords(toCode);
        const fromCountry = getAirportCountry(fromCode);
        const toCountry = getAirportCountry(toCode);

        if (fromCoords) {
          touchAirport(fromCode, fromCoords.lat, fromCoords.lng, tripId, tripName);
        }
        if (toCoords) {
          touchAirport(toCode, toCoords.lat, toCoords.lng, tripId, tripName);
        }
        if (fromCountry) {
          touchCountry(fromCountry, fromCode, fromCoords, tripId, tripName);
        }
        if (toCountry) {
          touchCountry(toCountry, toCode, toCoords, tripId, tripName);
        }

        if (!fromCoords || !toCoords || fromCode === toCode) {
          continue;
        }

        const legDistance = calculateHaversineKm(
          fromCoords.lat,
          fromCoords.lng,
          toCoords.lat,
          toCoords.lng
        );

        totalFlights += 1;
        rawTotalDistanceKm += legDistance;

        // Deduplicate corridor arcs regardless of outbound/inbound direction so overlapping curves don't stack.
        const corridorKey =
          fromCode < toCode ? `${fromCode}-${toCode}` : `${toCode}-${fromCode}`;
        const existingArc = arcMap.get(corridorKey);
        if (existingArc) {
          existingArc.flightCount += 1;
          appendTripRef(existingArc.tripIds, existingArc.tripNames, tripId, tripName);
        } else {
          arcMap.set(corridorKey, {
            id: `arc-${corridorKey}`,
            fromCode,
            toCode,
            fromLat: fromCoords.lat,
            fromLng: fromCoords.lng,
            toLat: toCoords.lat,
            toLng: toCoords.lng,
            distanceKm: Math.round(legDistance),
            flightCount: 1,
            tripIds: [tripId],
            tripNames: [tripName],
          });
        }
      }
    }

    if (tripFlights.length === 0) {
      const fallbackCountry = inferCountryFromDestination(trip.destination);
      if (fallbackCountry) {
        touchCountry(fallbackCountry, undefined, undefined, tripId, tripName);
      }
    }

    for (const day of trip.itinerary ?? []) {
      for (const item of day.items ?? []) {
        const coords = parseValidCoordPair(item.lat, item.lng);
        if (!coords) continue;

        const label =
          (item.placeName || "").trim() ||
          (trip.destination || "").trim() ||
          tripName;

        let nearestCluster: GlobePin | null = null;
        let nearestDist = Infinity;

        for (const cluster of placeClusters) {
          const dist = calculateHaversineKm(
            cluster.lat,
            cluster.lng,
            coords.lat,
            coords.lng
          );
          if (dist <= PLACE_CLUSTER_RADIUS_KM && dist < nearestDist) {
            nearestDist = dist;
            nearestCluster = cluster;
          }
        }

        if (nearestCluster) {
          const prevCount = nearestCluster.visitCount;
          const nextCount = prevCount + 1;
          nearestCluster.lat =
            (nearestCluster.lat * prevCount + coords.lat) / nextCount;
          nearestCluster.lng =
            (nearestCluster.lng * prevCount + coords.lng) / nextCount;
          nearestCluster.visitCount = nextCount;
          appendTripRef(
            nearestCluster.tripIds,
            nearestCluster.tripNames,
            tripId,
            tripName
          );
        } else {
          placeClusters.push({
            id: `place-${placeClusters.length + 1}`,
            label,
            lat: coords.lat,
            lng: coords.lng,
            kind: "place",
            tripIds: [tripId],
            tripNames: [tripName],
            visitCount: 1,
          });
        }
      }
    }
  }

  const airportPins = Array.from(airportMap.values()).sort((a, b) => {
    if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
    return a.label.localeCompare(b.label);
  });

  const placePins = placeClusters.sort((a, b) => {
    if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
    return a.label.localeCompare(b.label);
  });

  const pins = [...airportPins, ...placePins].sort((a, b) => {
    if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
    if (a.kind !== b.kind) return a.kind === "airport" ? -1 : 1;
    return a.label.localeCompare(b.label);
  });

  const arcs = Array.from(arcMap.values()).sort((a, b) => {
    if (b.flightCount !== a.flightCount) return b.flightCount - a.flightCount;
    return b.distanceKm - a.distanceKm;
  });

  const countries = Array.from(countryMap.values()).sort((a, b) => {
    if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
    return a.code.localeCompare(b.code);
  });

  const totalDistanceKm = Math.round(rawTotalDistanceKm);
  const earthLaps = totalDistanceKm / EARTH_CIRCUMFERENCE_KM;

  return {
    pins,
    arcs,
    countries,
    stats: {
      totalTrips: filteredTrips.length,
      totalFlights,
      totalDistanceKm,
      earthLaps,
      totalAirports: airportPins.length,
      totalPlaces: placePins.length,
      totalCountries: countries.length,
      availableYears,
    },
  };
}
