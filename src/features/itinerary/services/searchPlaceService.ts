import { resolveLocationInputAsync } from "./mapUrlService";
import {
  getAirportCoords,
  resolveAirportCoordsFromPlaceName,
} from "../../flights/services/airportCoordsService";

export interface PlaceSearchResult {
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
  lon: number; // alias for Leaflet lon compatibility
  source: "google_url" | "raw_coords" | "osm" | "photon" | "wikidata";
  distanceKm?: number;
}

export interface SearchOptions {
  lat?: number;
  lng?: number;
  viewbox?: {
    west: number;
    south: number;
    east: number;
    north: number;
  };
  language?: string;
  limit?: number;
  destination?: string;
  anchorPoints?: Array<{ lat: number; lng: number }>;
}

const DESTINATION_CITY_COORDS: Array<[string, { lat: number; lng: number }]> = [
  // Taiwan
  ["new taipei", { lat: 25.012, lng: 121.4657 }],
  ["新北", { lat: 25.012, lng: 121.4657 }],
  ["taipei", { lat: 25.033, lng: 121.5654 }],
  ["台北", { lat: 25.033, lng: 121.5654 }],
  ["臺北", { lat: 25.033, lng: 121.5654 }],
  ["taichung", { lat: 24.1477, lng: 120.6736 }],
  ["台中", { lat: 24.1477, lng: 120.6736 }],
  ["臺中", { lat: 24.1477, lng: 120.6736 }],
  ["tainan", { lat: 22.9999, lng: 120.2269 }],
  ["台南", { lat: 22.9999, lng: 120.2269 }],
  ["臺南", { lat: 22.9999, lng: 120.2269 }],
  ["kaohsiung", { lat: 22.6273, lng: 120.3014 }],
  ["高雄", { lat: 22.6273, lng: 120.3014 }],
  ["hualien", { lat: 23.9872, lng: 121.6016 }],
  ["花蓮", { lat: 23.9872, lng: 121.6016 }],
  ["taitung", { lat: 22.7583, lng: 121.1444 }],
  ["台東", { lat: 22.7583, lng: 121.1444 }],
  ["臺東", { lat: 22.7583, lng: 121.1444 }],
  // Japan
  ["tokyo", { lat: 35.6762, lng: 139.6503 }],
  ["東京", { lat: 35.6762, lng: 139.6503 }],
  ["kyoto", { lat: 35.0116, lng: 135.7681 }],
  ["京都", { lat: 35.0116, lng: 135.7681 }],
  ["osaka", { lat: 34.6937, lng: 135.5023 }],
  ["大阪", { lat: 34.6937, lng: 135.5023 }],
  ["fukuoka", { lat: 33.5902, lng: 130.4017 }],
  ["福岡", { lat: 33.5902, lng: 130.4017 }],
  ["sapporo", { lat: 43.0618, lng: 141.3545 }],
  ["札幌", { lat: 43.0618, lng: 141.3545 }],
  ["hokkaido", { lat: 43.0618, lng: 141.3545 }],
  ["北海道", { lat: 43.0618, lng: 141.3545 }],
  ["okinawa", { lat: 26.2124, lng: 127.6809 }],
  ["沖繩", { lat: 26.2124, lng: 127.6809 }],
  ["naha", { lat: 26.2124, lng: 127.6809 }],
  ["那霸", { lat: 26.2124, lng: 127.6809 }],
  ["nagoya", { lat: 35.1815, lng: 136.9066 }],
  ["名古屋", { lat: 35.1815, lng: 136.9066 }],
  ["yokohama", { lat: 35.4437, lng: 139.638 }],
  ["橫濱", { lat: 35.4437, lng: 139.638 }],
  ["nara", { lat: 34.6851, lng: 135.8048 }],
  ["奈良", { lat: 34.6851, lng: 135.8048 }],
  ["kobe", { lat: 34.6901, lng: 135.1955 }],
  ["神戶", { lat: 34.6901, lng: 135.1955 }],
  ["hiroshima", { lat: 34.3853, lng: 132.4553 }],
  ["廣島", { lat: 34.3853, lng: 132.4553 }],
  ["kumamoto", { lat: 32.8032, lng: 130.7079 }],
  ["熊本", { lat: 32.8032, lng: 130.7079 }],
  ["kagoshima", { lat: 31.5966, lng: 130.5571 }],
  ["鹿兒島", { lat: 31.5966, lng: 130.5571 }],
  ["sendai", { lat: 38.2682, lng: 140.8694 }],
  ["仙台", { lat: 38.2682, lng: 140.8694 }],
  ["kanazawa", { lat: 36.5613, lng: 136.6562 }],
  ["金澤", { lat: 36.5613, lng: 136.6562 }],
  // Korea
  ["seoul", { lat: 37.5665, lng: 126.978 }],
  ["首爾", { lat: 37.5665, lng: 126.978 }],
  ["busan", { lat: 35.1796, lng: 129.0756 }],
  ["釜山", { lat: 35.1796, lng: 129.0756 }],
  ["jeju", { lat: 33.4996, lng: 126.5312 }],
  ["濟州", { lat: 33.4996, lng: 126.5312 }],
  // Hong Kong, Macau, Singapore, SE Asia
  ["hong kong", { lat: 22.3193, lng: 114.1694 }],
  ["香港", { lat: 22.3193, lng: 114.1694 }],
  ["macau", { lat: 22.1987, lng: 113.5439 }],
  ["澳門", { lat: 22.1987, lng: 113.5439 }],
  ["singapore", { lat: 1.3521, lng: 103.8198 }],
  ["新加坡", { lat: 1.3521, lng: 103.8198 }],
  ["bangkok", { lat: 13.7563, lng: 100.5018 }],
  ["曼谷", { lat: 13.7563, lng: 100.5018 }],
  ["chiang mai", { lat: 18.7883, lng: 98.9853 }],
  ["清邁", { lat: 18.7883, lng: 98.9853 }],
  ["kuala lumpur", { lat: 3.139, lng: 101.6869 }],
  ["吉隆坡", { lat: 3.139, lng: 101.6869 }],
  ["hanoi", { lat: 21.0285, lng: 105.8542 }],
  ["河內", { lat: 21.0285, lng: 105.8542 }],
  ["ho chi minh", { lat: 10.8231, lng: 106.6297 }],
  ["胡志明", { lat: 10.8231, lng: 106.6297 }],
  ["bali", { lat: -8.3405, lng: 115.092 }],
  ["峇里島", { lat: -8.3405, lng: 115.092 }],
  // Europe
  ["zurich", { lat: 47.3769, lng: 8.5417 }],
  ["蘇黎世", { lat: 47.3769, lng: 8.5417 }],
  ["switzerland", { lat: 46.8182, lng: 8.2275 }],
  ["swiss", { lat: 46.8182, lng: 8.2275 }],
  ["瑞士", { lat: 46.8182, lng: 8.2275 }],
  ["london", { lat: 51.5072, lng: -0.1276 }],
  ["倫敦", { lat: 51.5072, lng: -0.1276 }],
  ["paris", { lat: 48.8566, lng: 2.3522 }],
  ["巴黎", { lat: 48.8566, lng: 2.3522 }],
  ["rome", { lat: 41.9028, lng: 12.4964 }],
  ["羅馬", { lat: 41.9028, lng: 12.4964 }],
  ["milan", { lat: 45.4642, lng: 9.19 }],
  ["米蘭", { lat: 45.4642, lng: 9.19 }],
  ["barcelona", { lat: 41.3874, lng: 2.1686 }],
  ["巴塞隆納", { lat: 41.3874, lng: 2.1686 }],
  ["amsterdam", { lat: 52.3676, lng: 4.9041 }],
  ["阿姆斯特丹", { lat: 52.3676, lng: 4.9041 }],
  ["vienna", { lat: 48.2082, lng: 16.3738 }],
  ["維也納", { lat: 48.2082, lng: 16.3738 }],
  ["prague", { lat: 50.0755, lng: 14.4378 }],
  ["布拉格", { lat: 50.0755, lng: 14.4378 }],
  ["munich", { lat: 48.1351, lng: 11.582 }],
  ["慕尼黑", { lat: 48.1351, lng: 11.582 }],
  // North America & Oceania
  ["new york", { lat: 40.7128, lng: -74.006 }],
  ["紐約", { lat: 40.7128, lng: -74.006 }],
  ["san francisco", { lat: 37.7749, lng: -122.4194 }],
  ["舊金山", { lat: 37.7749, lng: -122.4194 }],
  ["los angeles", { lat: 34.0522, lng: -118.2437 }],
  ["洛杉磯", { lat: 34.0522, lng: -118.2437 }],
  ["vancouver", { lat: 49.2827, lng: -123.1207 }],
  ["溫哥華", { lat: 49.2827, lng: -123.1207 }],
  ["toronto", { lat: 43.6532, lng: -79.3832 }],
  ["多倫多", { lat: 43.6532, lng: -79.3832 }],
  ["sydney", { lat: -33.8688, lng: 151.2093 }],
  ["雪梨", { lat: -33.8688, lng: 151.2093 }],
  ["melbourne", { lat: -37.8136, lng: 144.9631 }],
  ["墨爾本", { lat: -37.8136, lng: 144.9631 }],
];

const isValidLatLng = (lat?: number, lng?: number): lat is number =>
  typeof lat === "number" &&
  typeof lng === "number" &&
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  lat >= -90 &&
  lat <= 90 &&
  lng >= -180 &&
  lng <= 180;

const parseStrictCoord = (value: unknown): number => {
  if (value == null) return Number.NaN;
  if (typeof value === "number") return Number.isFinite(value) ? value : Number.NaN;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return Number.NaN;
    return Number(trimmed);
  }
  return Number.NaN;
};

/**
 * Calculates distance (km) between two points using Haversine formula.
 */
const calculateDistanceKm = (
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number => {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const resolveDestinationCoords = (destination?: string): { lat: number; lng: number } | null => {
  if (!destination || !destination.trim()) return null;
  const trimmed = destination.trim();

  const directAirport =
    getAirportCoords(trimmed) || resolveAirportCoordsFromPlaceName(trimmed);
  if (directAirport) return directAirport;

  const parenIataMatch = trimmed.match(/\(([A-Za-z]{3})\)/);
  if (parenIataMatch) {
    const codeCoords = getAirportCoords(parenIataMatch[1]);
    if (codeCoords) return codeCoords;
  }

  const lower = trimmed.toLowerCase();
  for (const [key, coords] of DESTINATION_CITY_COORDS) {
    if (lower.includes(key)) {
      return { lat: coords.lat, lng: coords.lng };
    }
  }

  return null;
};

/**
 * Resolves the geographic search bias center in priority order:
 * 1. Explicit options.lat / options.lng
 * 2. Centroid of valid options.anchorPoints
 * 3. Destination city or airport lookup (reusing airportCoordsService)
 */
export const computeSearchBiasCenter = (
  options?: SearchOptions
): { lat: number; lng: number } | null => {
  if (!options) return null;

  if (isValidLatLng(options.lat, options.lng)) {
    return { lat: options.lat, lng: options.lng };
  }

  if (Array.isArray(options.anchorPoints) && options.anchorPoints.length > 0) {
    const valid = options.anchorPoints.filter(
      (pt) => pt && isValidLatLng(pt.lat, pt.lng)
    );
    if (valid.length > 0) {
      const sum = valid.reduce(
        (acc, pt) => ({ lat: acc.lat + pt.lat, lng: acc.lng + pt.lng }),
        { lat: 0, lng: 0 }
      );
      return {
        lat: sum.lat / valid.length,
        lng: sum.lng / valid.length,
      };
    }
  }

  return resolveDestinationCoords(options.destination);
};

const SOURCE_DEDUPE_PRIORITY: Record<PlaceSearchResult["source"], number> = {
  google_url: 1000,
  raw_coords: 900,
  osm: 40,
  photon: 30,
  wikidata: 20,
};

const getPlaceDetailScore = (item: PlaceSearchResult): number => {
  const base = SOURCE_DEDUPE_PRIORITY[item.source] ?? 0;
  const subtitleLen = item.subtitle ? Math.min(item.subtitle.trim().length, 60) : 0;
  const titleLen = item.title ? Math.min(item.title.trim().length, 30) : 0;
  return base + subtitleLen + titleLen * 0.5;
};

/**
 * Spatially deduplicates place results within `thresholdMeters` (default 80m),
 * keeping the higher-priority / more detailed entry for each cluster.
 */
export const dedupePlaceResults = (
  results: PlaceSearchResult[],
  thresholdMeters: number = 80
): PlaceSearchResult[] => {
  if (!Array.isArray(results) || results.length === 0) return [];
  const thresholdKm = Math.max(0, thresholdMeters) / 1000;
  const kept: PlaceSearchResult[] = [];

  for (const candidate of results) {
    if (!isValidLatLng(candidate.lat, candidate.lng)) continue;

    const matchIdx = kept.findIndex(
      (existing) =>
        calculateDistanceKm(existing.lat, existing.lng, candidate.lat, candidate.lng) <=
        thresholdKm
    );

    if (matchIdx === -1) {
      kept.push(candidate);
      continue;
    }

    if (getPlaceDetailScore(candidate) > getPlaceDetailScore(kept[matchIdx])) {
      kept[matchIdx] = candidate;
    }
  }

  return kept;
};

const SOURCE_SCORE_WEIGHT: Record<PlaceSearchResult["source"], number> = {
  google_url: 30,
  raw_coords: 25,
  wikidata: 14,
  osm: 12,
  photon: 8,
};

const normalizeText = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[\s\-_.,'’"()（）【】]+/g, " ")
    .trim();

const compactText = (value: string): string => normalizeText(value).replace(/\s+/g, "");

const computeNameSimilarityScore = (
  title: string,
  subtitle: string,
  query: string
): number => {
  const normQuery = normalizeText(query);
  const normTitle = normalizeText(title);
  if (!normQuery || !normTitle) return 0;

  const compQuery = compactText(query);
  const compTitle = compactText(title);

  let score = 0;

  if (normTitle === normQuery || (compQuery && compTitle === compQuery)) {
    score = 120;
  } else if (
    normTitle.startsWith(normQuery) ||
    (compQuery && compTitle.startsWith(compQuery))
  ) {
    score = 85;
  } else if (
    normTitle.includes(normQuery) ||
    (compQuery && compTitle.includes(compQuery))
  ) {
    score = 60;
  } else if (
    (normTitle.length >= 2 && normQuery.includes(normTitle)) ||
    (compTitle.length >= 2 && compQuery.includes(compTitle))
  ) {
    score = 45;
  } else {
    const queryTokens = normQuery.split(" ").filter(Boolean);
    const titleTokens = new Set(normTitle.split(" ").filter(Boolean));
    if (queryTokens.length > 1) {
      const overlap = queryTokens.filter((t) => titleTokens.has(t)).length;
      score = (overlap / queryTokens.length) * 40;
    } else if (compQuery.length >= 2) {
      // Character overlap fallback for CJK or single-token partial matches
      const titleChars = new Set(compTitle.split(""));
      const queryChars = compQuery.split("");
      const overlap = queryChars.filter((c) => titleChars.has(c)).length;
      score = (overlap / queryChars.length) * 35;
    }
  }

  if (subtitle) {
    const normSub = normalizeText(subtitle);
    if (normSub.includes(normQuery)) {
      score += 8;
    }
  }

  return score;
};

/**
 * Scores a search result by combining name similarity, distance decay from bias center
 * (strongly preferring same-city results < 30km), and source/landmark weight.
 */
export const scorePlaceResult = (
  result: PlaceSearchResult,
  query: string,
  center: { lat: number; lng: number } | null
): number => {
  const nameScore = computeNameSimilarityScore(
    result.title || "",
    result.subtitle || "",
    query || ""
  );

  let distanceScore = 0;
  if (center && isValidLatLng(center.lat, center.lng) && isValidLatLng(result.lat, result.lng)) {
    const distKm =
      typeof result.distanceKm === "number" && Number.isFinite(result.distanceKm)
        ? result.distanceKm
        : calculateDistanceKm(center.lat, center.lng, result.lat, result.lng);

    if (distKm <= 30) {
      distanceScore = 80 * Math.exp(-distKm / 25);
    } else if (distKm <= 200) {
      distanceScore = 24 * Math.exp(-(distKm - 30) / 100);
    } else {
      distanceScore = -Math.min(40, Math.log10(distKm / 200) * 20);
    }
  }

  const sourceWeight = SOURCE_SCORE_WEIGHT[result.source] ?? 0;
  const detailBonus = result.subtitle?.trim()
    ? Math.min(6, Math.ceil(result.subtitle.trim().length / 10))
    : 0;

  return nameScore + distanceScore + sourceWeight + detailBonus;
};

/**
 * Clean place name from full address string.
 */
const extractPlaceTitle = (displayName: string): { title: string; subtitle: string } => {
  const parts = displayName
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return { title: displayName, subtitle: "" };
  }
  const title = parts[0];
  const subtitle = parts.slice(1, 4).join(", ");
  return { title, subtitle };
};

interface WikipediaPageResult {
  title?: string;
  description?: string;
  coordinates?: Array<{ lat?: number; lon?: number; lng?: number }>;
}

interface WikipediaSearchResponse {
  query?: {
    pages?: Record<string, WikipediaPageResult>;
  };
}

/**
 * Intelligent, 100% free place search engine.
 * Combines client-side & serverless URL parsing, OpenStreetMap Nominatim,
 * Komoot Photon, and Wikipedia Geosearch with bias-center scoring and spatial dedupe.
 * Zero Google API keys or token costs required.
 */
export const searchFreePlaces = async (
  query: string,
  options?: SearchOptions
): Promise<PlaceSearchResult[]> => {
  if (!query || !query.trim()) return [];
  const trimmed = query.trim();

  // 1. Check if user pasted a Google Maps URL (full or short), share text, or raw coordinates
  const resolved = await resolveLocationInputAsync(trimmed);
  if (resolved) {
    const isUrl = resolved.source !== "raw_coords";
    return [
      {
        title: resolved.placeName,
        subtitle:
          resolved.source === "data_pin"
            ? "Google Maps 精確標記位置 (Exact Pin)"
            : isUrl
            ? "來自 Google Maps 連結"
            : "貼上的自訂座標",
        lat: resolved.lat,
        lng: resolved.lng,
        lon: resolved.lng,
        source: isUrl ? "google_url" : "raw_coords",
      },
    ];
  }

  const { viewbox, language = "zh-TW", limit = 6 } = options || {};
  const center = computeSearchBiasCenter(options);
  const rawResults: PlaceSearchResult[] = [];

  // 2. Build Nominatim request with viewbox bias and multilingual headers
  let viewboxParam = "";
  if (viewbox) {
    viewboxParam = `&viewbox=${viewbox.west},${viewbox.north},${viewbox.east},${viewbox.south}&bounded=0`;
  } else if (center) {
    const delta = 0.5; // ~55km bounding box around bias center
    viewboxParam = `&viewbox=${center.lng - delta},${center.lat + delta},${center.lng + delta},${center.lat - delta}&bounded=0`;
  }

  const nominatimPromise = fetch(
    `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      trimmed
    )}&limit=${limit}${viewboxParam}`,
    {
      headers: {
        "User-Agent": "GoTravelApp/1.0 (Contact: admin@gotravel.app)",
        "Accept-Language": language.startsWith("en")
          ? "en,zh-TW;q=0.5"
          : "zh-TW,zh;q=0.9,en;q=0.6",
      },
    }
  )
    .then((res) => (res.ok ? res.json() : []))
    .catch((err) => {
      console.warn("Nominatim search error:", err);
      return [];
    });

  // 3. Build Photon request with bias center
  const photonBias = center ? `&lat=${center.lat}&lon=${center.lng}` : "";
  const photonPromise = fetch(
    `https://photon.komoot.io/api/?q=${encodeURIComponent(trimmed)}&limit=${limit}${photonBias}`
  )
    .then((res) => (res.ok ? res.json() : { features: [] }))
    .catch((err) => {
      console.warn("Photon search error:", err);
      return { features: [] };
    });

  // 4. Build free Wikipedia Geosearch request for landmarks/POIs
  const wikiHost = language.startsWith("en") ? "en.wikipedia.org" : "zh.wikipedia.org";
  const wikiPromise: Promise<WikipediaSearchResponse> = fetch(
    `https://${wikiHost}/w/api.php?action=query&format=json&origin=*&generator=search&gsrsearch=${encodeURIComponent(
      trimmed
    )}&gsrlimit=4&prop=coordinates|description`
  )
    .then((res) => (res.ok ? (res.json() as Promise<WikipediaSearchResponse>) : {}))
    .catch((err) => {
      console.warn("Wikipedia search error:", err);
      return {};
    });

  // Execute all 3 sources in parallel
  const [nomData, photonData, wikiData] = await Promise.all([
    nominatimPromise,
    photonPromise,
    wikiPromise,
  ]);

  // Process Nominatim results
  if (Array.isArray(nomData)) {
    for (const item of nomData) {
      const pLat = parseFloat(item.lat);
      const pLng = parseFloat(item.lon);
      if (!isValidLatLng(pLat, pLng)) continue;

      const { title, subtitle } = extractPlaceTitle(item.display_name || "");
      const distanceKm = center
        ? calculateDistanceKm(center.lat, center.lng, pLat, pLng)
        : undefined;
      rawResults.push({
        title,
        subtitle,
        lat: pLat,
        lng: pLng,
        lon: pLng,
        source: "osm",
        distanceKm,
      });
    }
  }

  // Process Photon results
  if (photonData?.features && Array.isArray(photonData.features)) {
    for (const f of photonData.features) {
      const coords = f.geometry?.coordinates;
      if (!coords || coords.length < 2) continue;
      const pLng = parseStrictCoord(coords[0]);
      const pLat = parseStrictCoord(coords[1]);
      if (!isValidLatLng(pLat, pLng)) continue;

      const props = f.properties || {};
      const title = props.name || props.street || "景點位置";
      const addrParts = [props.street, props.city, props.state, props.country].filter(Boolean);
      const subtitle = addrParts.join(", ");
      const distanceKm = center
        ? calculateDistanceKm(center.lat, center.lng, pLat, pLng)
        : undefined;

      rawResults.push({
        title,
        subtitle,
        lat: pLat,
        lng: pLng,
        lon: pLng,
        source: "photon",
        distanceKm,
      });
    }
  }

  // Process Wikipedia Geosearch results
  const wikiPages = wikiData?.query?.pages as Record<string, WikipediaPageResult> | undefined;
  if (wikiPages && typeof wikiPages === "object") {
    for (const page of Object.values(wikiPages)) {
      const coord = Array.isArray(page.coordinates) ? page.coordinates[0] : undefined;
      if (!coord) continue;
      const pLat = parseStrictCoord(coord.lat);
      const pLng = parseStrictCoord(coord.lon ?? coord.lng);
      if (!isValidLatLng(pLat, pLng)) continue;

      const title = page.title?.trim();
      if (!title) continue;
      const subtitle =
        page.description?.trim() ||
        (language.startsWith("en") ? "Wikipedia Landmark" : "Wikipedia 百科地標");
      const distanceKm = center
        ? calculateDistanceKm(center.lat, center.lng, pLat, pLng)
        : undefined;

      rawResults.push({
        title,
        subtitle,
        lat: pLat,
        lng: pLng,
        lon: pLng,
        source: "wikidata",
        distanceKm,
      });
    }
  }

  // Dedupe spatially within 80m, then rank by relevance + proximity + source/landmark weight
  const deduped = dedupePlaceResults(rawResults);
  deduped.sort(
    (a, b) => scorePlaceResult(b, trimmed, center) - scorePlaceResult(a, trimmed, center)
  );

  return deduped.slice(0, limit);
};
