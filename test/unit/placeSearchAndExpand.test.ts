import { describe, it, expect, vi, afterEach } from "vitest";
import handler, {
  isAllowedShortMapUrl,
  isValidExpandedGoogleUrl,
} from "../../api/expand-map-url";
import {
  isShortGoogleMapsUrl,
  extractShortGoogleMapsUrl,
  expandShortGoogleMapsUrl,
  parseGoogleMapsUrl,
  resolveLocationInputAsync,
} from "../../src/features/itinerary/services/mapUrlService";
import {
  computeSearchBiasCenter,
  dedupePlaceResults,
  scorePlaceResult,
  searchFreePlaces,
  type PlaceSearchResult,
} from "../../src/features/itinerary/services/searchPlaceService";

const createMockRes = () => {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let jsonBody: unknown = undefined;

  const res = {
    setHeader: vi.fn((name: string, value: string) => {
      headers[name] = value;
    }),
    status: vi.fn((code: number) => {
      statusCode = code;
      return res;
    }),
    json: vi.fn((payload: unknown) => {
      jsonBody = payload;
    }),
  };

  return {
    res,
    getStatus: () => statusCode,
    getJson: () => jsonBody,
    getHeaders: () => headers,
  };
};

describe("Phase 18: Place Search & Short Map URL Expansion", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("api/expand-map-url: isAllowedShortMapUrl (SSRF Allowlist)", () => {
    it("accepts valid Google short map URLs", () => {
      expect(isAllowedShortMapUrl("https://maps.app.goo.gl/AbCdEf123")).toBe(true);
      expect(isAllowedShortMapUrl("http://maps.app.goo.gl/xyz")).toBe(true);
      expect(isAllowedShortMapUrl("https://goo.gl/maps/abc123?g_st=ic")).toBe(true);
      expect(isAllowedShortMapUrl("https://g.co/kgs/9xYz12")).toBe(true);
      expect(isAllowedShortMapUrl("https://g.co/maps/tokyo101")).toBe(true);
    });

    it("rejects SSRF targets, non-http protocols, credentials, and non-Google domains", () => {
      expect(isAllowedShortMapUrl("http://localhost:3000/maps")).toBe(false);
      expect(isAllowedShortMapUrl("http://127.0.0.1/admin")).toBe(false);
      expect(isAllowedShortMapUrl("http://169.254.169.254/latest/meta-data")).toBe(false);
      expect(isAllowedShortMapUrl("http://[::1]/maps")).toBe(false);
      expect(isAllowedShortMapUrl("https://evil.com/maps.app.goo.gl/abc")).toBe(false);
      expect(isAllowedShortMapUrl("file:///etc/passwd")).toBe(false);
      expect(isAllowedShortMapUrl("javascript:alert(1)")).toBe(false);
      expect(isAllowedShortMapUrl("https://user:pass@maps.app.goo.gl/abc")).toBe(false);
      expect(isAllowedShortMapUrl("https://maps.app.goo.gl:8080/abc")).toBe(false);
      expect(isAllowedShortMapUrl("https://goo.gl/other/abc")).toBe(false);
      expect(isAllowedShortMapUrl("https://g.co/about")).toBe(false);
      expect(isAllowedShortMapUrl("")).toBe(false);
      expect(isAllowedShortMapUrl("not a url")).toBe(false);
    });
  });

  describe("api/expand-map-url: isValidExpandedGoogleUrl", () => {
    it("accepts real Google TLDs and rejects spoofed Google subdomains and custom ports", () => {
      expect(isValidExpandedGoogleUrl("https://www.google.com/maps/place/Tokyo")).toBe(true);
      expect(isValidExpandedGoogleUrl("https://maps.google.co.jp/maps?q=35.6,139.7")).toBe(true);
      expect(isValidExpandedGoogleUrl("https://www.google.com.tw/maps/@25.03,121.56,15z")).toBe(true);
      expect(isValidExpandedGoogleUrl("https://goo.gl/maps/abc123")).toBe(true);

      expect(isValidExpandedGoogleUrl("https://google.evil.com/maps")).toBe(false);
      expect(isValidExpandedGoogleUrl("https://maps.google.attacker.io/maps")).toBe(false);
      expect(isValidExpandedGoogleUrl("https://www.google.com:8443/maps")).toBe(false);
      expect(isValidExpandedGoogleUrl("https://user:pass@www.google.com/maps")).toBe(false);
      expect(isValidExpandedGoogleUrl("http://127.0.0.1/maps")).toBe(false);
    });
  });

  describe("api/expand-map-url: handler", () => {
    it("returns 400 when url is missing or fails allowlist", async () => {
      const mock1 = createMockRes();
      await handler({ method: "GET", query: {} }, mock1.res);
      expect(mock1.getStatus()).toBe(400);
      expect(mock1.getJson()).toEqual({ error: "Invalid or unsupported map short URL" });

      const mock2 = createMockRes();
      await handler(
        { method: "POST", body: { url: "http://169.254.169.254/latest" } },
        mock2.res
      );
      expect(mock2.getStatus()).toBe(400);
      expect(mock2.getJson()).toEqual({ error: "Invalid or unsupported map short URL" });
    });

    it("expands short URL via HEAD and sets Cache-Control header on GET", async () => {
      const expanded =
        "https://www.google.com/maps/place/Tokyo+Tower/@35.6585805,139.7454329,17z";
      const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        status: 200,
        url: expanded,
        body: { cancel: vi.fn().mockResolvedValue(undefined) },
      } as unknown as Response);

      const mock = createMockRes();
      await handler(
        { method: "GET", query: { url: "https://maps.app.goo.gl/abc123" } },
        mock.res
      );

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][1]?.method).toBe("HEAD");
      expect(mock.getStatus()).toBe(200);
      expect(mock.getHeaders()["Cache-Control"]).toBe(
        "public, s-maxage=86400, stale-while-revalidate=604800"
      );
      expect(mock.getJson()).toEqual({
        expandedUrl: expanded,
        originalUrl: "https://maps.app.goo.gl/abc123",
      });
    });

    it("falls back to GET when HEAD returns 405 or remains on short host, supporting POST", async () => {
      const expanded =
        "https://maps.google.com/maps?q=25.0339,121.5644";
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce({
          ok: false,
          status: 405,
          url: "https://maps.app.goo.gl/abc123",
          body: { cancel: vi.fn().mockResolvedValue(undefined) },
        } as unknown as Response)
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          url: expanded,
          body: { cancel: vi.fn().mockResolvedValue(undefined) },
        } as unknown as Response);

      const mock = createMockRes();
      await handler(
        { method: "POST", body: { url: "https://goo.gl/maps/xyz" } },
        mock.res
      );

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[0][1]?.method).toBe("HEAD");
      expect(fetchMock.mock.calls[1][1]?.method).toBe("GET");
      expect(mock.getStatus()).toBe(200);
      expect(mock.getJson()).toEqual({
        expandedUrl: expanded,
        originalUrl: "https://goo.gl/maps/xyz",
      });
    });

    it("rejects expanded URLs that leave Google domains", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        status: 200,
        url: "https://evil.com/phish",
        body: { cancel: vi.fn().mockResolvedValue(undefined) },
      } as unknown as Response);

      const mock = createMockRes();
      await handler(
        { method: "GET", query: { url: "https://maps.app.goo.gl/bad" } },
        mock.res
      );

      expect(mock.getStatus()).toBe(422);
    });

    it("follows valid 302 redirect chain using redirect: manual and returns 200", async () => {
      const expanded =
        "https://www.google.com/maps/place/Tokyo+Tower/@35.6585805,139.7454329,17z";
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce({
          ok: false,
          status: 302,
          url: "https://maps.app.goo.gl/chain1",
          headers: new Headers({ location: "https://goo.gl/maps/chain2" }),
          body: { cancel: vi.fn().mockResolvedValue(undefined) },
        } as unknown as Response)
        .mockResolvedValueOnce({
          ok: false,
          status: 302,
          url: "https://goo.gl/maps/chain2",
          headers: new Headers({ location: expanded }),
          body: { cancel: vi.fn().mockResolvedValue(undefined) },
        } as unknown as Response)
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          url: expanded,
          headers: new Headers(),
          body: { cancel: vi.fn().mockResolvedValue(undefined) },
        } as unknown as Response);

      const mock = createMockRes();
      await handler(
        { method: "GET", query: { url: "https://maps.app.goo.gl/chain1" } },
        mock.res
      );

      expect(fetchMock).toHaveBeenCalledTimes(3);
      expect(fetchMock.mock.calls[0][1]?.redirect).toBe("manual");
      expect(mock.getStatus()).toBe(200);
      expect(mock.getHeaders()["Cache-Control"]).toBe(
        "public, s-maxage=86400, stale-while-revalidate=604800"
      );
      expect(mock.getJson()).toEqual({
        expandedUrl: expanded,
        originalUrl: "https://maps.app.goo.gl/chain1",
      });
    });

    it("blocks 302 redirect hops to private IPs or evil/spoofed domains before fetching", async () => {
      const fetchPrivate = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: false,
        status: 302,
        url: "https://maps.app.goo.gl/ssrf",
        headers: new Headers({ location: "http://169.254.169.254/latest/meta-data" }),
        body: { cancel: vi.fn().mockResolvedValue(undefined) },
      } as unknown as Response);

      const mock1 = createMockRes();
      await handler(
        { method: "GET", query: { url: "https://maps.app.goo.gl/ssrf" } },
        mock1.res
      );
      expect(fetchPrivate).toHaveBeenCalledTimes(1);
      expect(mock1.getStatus()).toBe(422);

      vi.restoreAllMocks();
      const fetchSpoofed = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: false,
        status: 302,
        url: "https://maps.app.goo.gl/spoof",
        headers: new Headers({ location: "https://google.evil.com/maps" }),
        body: { cancel: vi.fn().mockResolvedValue(undefined) },
      } as unknown as Response);

      const mock2 = createMockRes();
      await handler(
        { method: "GET", query: { url: "https://maps.app.goo.gl/spoof" } },
        mock2.res
      );
      expect(fetchSpoofed).toHaveBeenCalledTimes(1);
      expect(mock2.getStatus()).toBe(422);
    });

    it("rejects 404 upstream responses and returns 504 on AbortError", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: false,
        status: 404,
        url: "https://goo.gl/maps/bad",
        headers: new Headers(),
        body: { cancel: vi.fn().mockResolvedValue(undefined) },
      } as unknown as Response);

      const mock404 = createMockRes();
      await handler(
        { method: "GET", query: { url: "https://goo.gl/maps/bad" } },
        mock404.res
      );
      expect(mock404.getStatus()).toBe(502);

      vi.restoreAllMocks();
      const abortErr = new Error("The operation was aborted");
      abortErr.name = "AbortError";
      vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(abortErr);

      const mockTimeout = createMockRes();
      await handler(
        { method: "GET", query: { url: "https://maps.app.goo.gl/slow" } },
        mockTimeout.res
      );
      expect(mockTimeout.getStatus()).toBe(504);
    });
  });

  describe("mapUrlService: short URL detection & async resolution", () => {
    it("detects and extracts short Google Maps URLs even inside share text and CJK/punctuation delimiters", () => {
      expect(isShortGoogleMapsUrl("https://maps.app.goo.gl/abc")).toBe(true);
      expect(isShortGoogleMapsUrl("一蘭拉麵 https://maps.app.goo.gl/abc")).toBe(true);
      expect(isShortGoogleMapsUrl("地點：https://maps.app.goo.gl/abc")).toBe(true);
      expect(isShortGoogleMapsUrl("(https://maps.app.goo.gl/abc)")).toBe(true);
      expect(isShortGoogleMapsUrl("https://goo.gl/maps/xyz")).toBe(true);
      expect(isShortGoogleMapsUrl("https://g.co/kgs/12345")).toBe(true);
      expect(isShortGoogleMapsUrl("https://g.co/maps/67890")).toBe(true);
      expect(isShortGoogleMapsUrl("https://evil.com/maps.app.goo.gl/abc")).toBe(false);
      expect(isShortGoogleMapsUrl("https://www.google.com/maps/@35.6,139.7,15z")).toBe(false);
      expect(isShortGoogleMapsUrl("Tokyo Tower")).toBe(false);

      expect(extractShortGoogleMapsUrl("地點：https://maps.app.goo.gl/abc")).toBe(
        "https://maps.app.goo.gl/abc"
      );
      expect(extractShortGoogleMapsUrl("(https://maps.app.goo.gl/abc)")).toBe(
        "https://maps.app.goo.gl/abc"
      );
      expect(extractShortGoogleMapsUrl("一蘭拉麵 https://maps.app.goo.gl/abc)")).toBe(
        "https://maps.app.goo.gl/abc"
      );
      expect(extractShortGoogleMapsUrl("Tokyo Tower")).toBeNull();
    });

    it("parses expanded iOS dropped-pin URLs with %2C or /search/ coordinates", () => {
      const encodedQueryPin = parseGoogleMapsUrl(
        "https://maps.google.com/?q=35.6585805%2C139.7454329&entry=gps"
      );
      expect(encodedQueryPin).not.toBeNull();
      expect(encodedQueryPin?.lat).toBeCloseTo(35.6585805);
      expect(encodedQueryPin?.lng).toBeCloseTo(139.7454329);
      expect(encodedQueryPin?.source).toBe("query");

      const searchPathPin = parseGoogleMapsUrl(
        "https://www.google.com/maps/search/35.6585805,+139.7454329?entry=tts"
      );
      expect(searchPathPin).not.toBeNull();
      expect(searchPathPin?.lat).toBeCloseTo(35.6585805);
      expect(searchPathPin?.lng).toBeCloseTo(139.7454329);
      expect(searchPathPin?.source).toBe("path");
    });

    it("expandShortGoogleMapsUrl calls /api/expand-map-url and handles failures safely", async () => {
      const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          expandedUrl: "https://www.google.com/maps/place/Tokyo/@35.6762,139.6503,14z",
        }),
      } as Response);

      const url = await expandShortGoogleMapsUrl("https://maps.app.goo.gl/abc");
      expect(url).toBe("https://www.google.com/maps/place/Tokyo/@35.6762,139.6503,14z");
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/expand-map-url?url=https%3A%2F%2Fmaps.app.goo.gl%2Fabc",
        expect.any(Object)
      );

      vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("Network error"));
      await expect(expandShortGoogleMapsUrl("https://maps.app.goo.gl/fail")).resolves.toBeNull();
    });

    it("resolveLocationInputAsync preserves text prefix when expanded URL has only generic name", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          expandedUrl: "https://maps.google.com/?q=35.6905,139.7035",
        }),
      } as Response);

      const resolved = await resolveLocationInputAsync(
        "一蘭拉麵 https://maps.app.goo.gl/ichiran"
      );
      expect(resolved).not.toBeNull();
      expect(resolved?.placeName).toBe("一蘭拉麵");
      expect(resolved?.lat).toBeCloseTo(35.6905);
      expect(resolved?.lng).toBeCloseTo(139.7035);
      expect(resolved?.expandedUrl).toBe("https://maps.google.com/?q=35.6905,139.7035");
    });

    it("resolveLocationInputAsync keeps specific /place/ name from expanded URL", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          expandedUrl:
            "https://www.google.com/maps/place/Ichiran+Shinjuku/@35.6905,139.7035,17z/data=!3d35.6906!4d139.7036",
        }),
      } as Response);

      const resolved = await resolveLocationInputAsync(
        "拉麵 https://maps.app.goo.gl/ichiran"
      );
      expect(resolved?.placeName).toBe("Ichiran Shinjuku");
      expect(resolved?.source).toBe("data_pin");
      expect(resolved?.lat).toBeCloseTo(35.6906);
      expect(resolved?.lng).toBeCloseTo(139.7036);
    });
  });

  describe("searchPlaceService: bias center, dedupe, scoring & multi-source search", () => {
    it("computeSearchBiasCenter follows explicit > anchorPoints > destination priority", () => {
      expect(
        computeSearchBiasCenter({
          lat: 25.0,
          lng: 121.5,
          anchorPoints: [{ lat: 35.6, lng: 139.7 }],
          destination: "Osaka",
        })
      ).toEqual({ lat: 25.0, lng: 121.5 });

      const centroid = computeSearchBiasCenter({
        anchorPoints: [
          { lat: 35.0, lng: 135.0 },
          { lat: 35.2, lng: 135.4 },
          { lat: Number.NaN, lng: 135.0 },
        ],
        destination: "Taipei",
      });
      expect(centroid?.lat).toBeCloseTo(35.1);
      expect(centroid?.lng).toBeCloseTo(135.2);

      const airportBias = computeSearchBiasCenter({ destination: "NRT" });
      expect(airportBias?.lat).toBeCloseTo(35.772);
      expect(airportBias?.lng).toBeCloseTo(140.3929);

      const cityBias = computeSearchBiasCenter({ destination: "京都自由行" });
      expect(cityBias?.lat).toBeCloseTo(35.0116);
      expect(cityBias?.lng).toBeCloseTo(135.7681);

      expect(computeSearchBiasCenter({})).toBeNull();
    });

    it("dedupePlaceResults merges points within 80m keeping more detailed / higher priority", () => {
      const results: PlaceSearchResult[] = [
        {
          title: "Tokyo Tower",
          subtitle: "",
          lat: 35.65858,
          lng: 139.74543,
          lon: 139.74543,
          source: "photon",
        },
        {
          title: "Tokyo Tower",
          subtitle: "4-2-8 Shibakoen, Minato, Tokyo, Japan",
          lat: 35.65865, // ~8m away
          lng: 139.74548,
          lon: 139.74548,
          source: "osm",
        },
        {
          title: "Zojo-ji Temple",
          subtitle: "Shibakoen, Minato",
          lat: 35.6574, // >130m away
          lng: 139.7482,
          lon: 139.7482,
          source: "wikidata",
        },
      ];

      const deduped = dedupePlaceResults(results, 80);
      expect(deduped).toHaveLength(2);
      expect(deduped[0].source).toBe("osm");
      expect(deduped[0].subtitle).toContain("Shibakoen");
      expect(deduped[1].title).toBe("Zojo-ji Temple");
    });

    it("scorePlaceResult favors exact/prefix matches and same-city results (<30km)", () => {
      const tokyoCenter = { lat: 35.6762, lng: 139.6503 };
      const localDisney: PlaceSearchResult = {
        title: "Tokyo Disneyland",
        subtitle: "Urayasu, Chiba, Japan",
        lat: 35.6329,
        lng: 139.8804,
        lon: 139.8804,
        source: "osm",
      };
      const parisDisney: PlaceSearchResult = {
        title: "Disneyland Paris",
        subtitle: "Chessy, France",
        lat: 48.8674,
        lng: 2.7836,
        lon: 2.7836,
        source: "osm",
      };
      const exactLocal: PlaceSearchResult = {
        title: "Disney",
        subtitle: "Tokyo Station Shop",
        lat: 35.6812,
        lng: 139.7671,
        lon: 139.7671,
        source: "wikidata",
      };

      expect(scorePlaceResult(localDisney, "Disney", tokyoCenter)).toBeGreaterThan(
        scorePlaceResult(parisDisney, "Disney", tokyoCenter)
      );
      expect(scorePlaceResult(exactLocal, "Disney", tokyoCenter)).toBeGreaterThan(
        scorePlaceResult(localDisney, "Disney", tokyoCenter)
      );
    });

    it("searchFreePlaces resolves short URLs directly without calling OSM/Photon/Wikipedia", async () => {
      const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          expandedUrl:
            "https://www.google.com/maps/place/Senso-ji/@35.7147651,139.7966553,17z",
        }),
      } as Response);

      const results = await searchFreePlaces("https://maps.app.goo.gl/sensoji");
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({
        title: "Senso-ji",
        lat: 35.7147651,
        lng: 139.7966553,
        source: "google_url",
      });
    });

    it("searchFreePlaces queries Nominatim, Photon, and Wikipedia in parallel, dedupes, and sorts by score", async () => {
      const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes("nominatim.openstreetmap.org")) {
          return {
            ok: true,
            json: async () => [
              {
                display_name: "Taipei 101 Souvenir Shop, Xinyi, Taipei, Taiwan",
                lat: "25.0345",
                lon: "121.5648",
              },
              {
                display_name: "Taipei 101, Xinyi District, Taipei, Taiwan",
                lat: "25.033964",
                lon: "121.564468",
              },
            ],
          } as Response;
        }
        if (url.includes("photon.komoot.io")) {
          return {
            ok: true,
            json: async () => ({
              features: [
                {
                  geometry: { coordinates: [121.5645, 25.03398] }, // within 80m of OSM Taipei 101
                  properties: { name: "Taipei 101", country: "Taiwan" },
                },
                {
                  geometry: { coordinates: [-73.9857, 40.7484] },
                  properties: { name: "Taipei 101 Cafe", city: "New York", country: "USA" },
                },
              ],
            }),
          } as Response;
        }
        if (url.includes("en.wikipedia.org")) {
          return {
            ok: true,
            json: async () => ({
              query: {
                pages: {
                  "1": {
                    title: "Taipei 101",
                    description: "Skyscraper in Taipei, Taiwan",
                    coordinates: [{ lat: 25.03396, lon: 121.56447 }],
                  },
                  "2": {
                    title: "Taipei 101 Run Up",
                    // No coordinates -> should be skipped
                  },
                  "3": {
                    title: "Taipei 101/World Trade Center station",
                    description: "Taipei Metro station",
                    coordinates: [{ lat: 25.0331, lon: 121.5633 }],
                  },
                },
              },
            }),
          } as Response;
        }
        return { ok: false, json: async () => ({}) } as Response;
      });

      const results = await searchFreePlaces("Taipei 101", {
        destination: "Taipei",
        language: "en",
        limit: 5,
      });

      expect(fetchMock).toHaveBeenCalledTimes(3);
      // Duplicate Taipei 101 entries within 80m collapsed into 1; distant NYC result ranked below local results
      expect(results[0].title).toBe("Taipei 101");
      expect(results.some((r) => r.source === "wikidata")).toBe(true);
      expect(results.some((r) => r.title === "Taipei 101 Run Up")).toBe(false);
      const nycIndex = results.findIndex((r) => r.title === "Taipei 101 Cafe");
      if (nycIndex !== -1) {
        expect(nycIndex).toBeGreaterThan(0);
      }
    });

    it("skips null or empty-string coordinates in Photon and Wikipedia responses without coercing to 0,0", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes("nominatim.openstreetmap.org")) {
          return { ok: true, json: async () => [] } as Response;
        }
        if (url.includes("photon.komoot.io")) {
          return {
            ok: true,
            json: async () => ({
              features: [
                {
                  geometry: { coordinates: [null, ""] },
                  properties: { name: "Broken Photon Entry" },
                },
              ],
            }),
          } as Response;
        }
        if (url.includes("zh.wikipedia.org")) {
          return {
            ok: true,
            json: async () => ({
              query: {
                pages: {
                  "9": {
                    title: "Broken Wiki Entry",
                    coordinates: [{ lat: "", lon: null }],
                  },
                },
              },
            }),
          } as Response;
        }
        return { ok: false, json: async () => ({}) } as Response;
      });

      const results = await searchFreePlaces("Null Island Test");
      expect(results).toEqual([]);
    });
  });
});
