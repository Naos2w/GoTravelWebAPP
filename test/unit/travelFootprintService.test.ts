import { describe, it, expect } from "vitest";
import { Currency, FlightSegment, Trip } from "../../src/types";
import { WORLD_LAND_POLYGONS } from "../../src/features/trips/services/worldLandData";
import {
  aggregateTravelFootprint,
  calculateHaversineKm,
  latLngToVec3,
  projectOrthographic,
  sampleGreatCircleArc3D,
} from "../../src/features/trips/services/travelFootprintService";

const makeSegment = (
  departureAirport: string,
  arrivalAirport: string,
  segments?: FlightSegment[]
): FlightSegment => ({
  airline: "BR",
  flightNumber: "198",
  departureTime: "2025-04-01T08:50:00",
  arrivalTime: "2025-04-01T13:15:00",
  departureAirport,
  arrivalAirport,
  segments,
});

const makeTrip = (overrides: Partial<Trip>): Trip => ({
  id: "trip-1",
  name: "Sample Trip",
  startDate: "2025-04-01",
  endDate: "2025-04-05",
  destination: "Tokyo",
  flights: [],
  expenses: [],
  checklist: [],
  itinerary: [],
  ...overrides,
});

describe("worldLandData", () => {
  it("exports valid, closed WGS-84 landmass polygon rings", () => {
    expect(WORLD_LAND_POLYGONS.length).toBeGreaterThanOrEqual(15);

    for (const ring of WORLD_LAND_POLYGONS) {
      expect(ring.length).toBeGreaterThanOrEqual(4);
      const first = ring[0];
      const last = ring[ring.length - 1];
      expect(first[0]).toBe(last[0]);
      expect(first[1]).toBe(last[1]);

      for (const [lng, lat] of ring) {
        expect(Number.isFinite(lng)).toBe(true);
        expect(Number.isFinite(lat)).toBe(true);
        expect(lng).toBeGreaterThanOrEqual(-180);
        expect(lng).toBeLessThanOrEqual(180);
        expect(lat).toBeGreaterThanOrEqual(-90);
        expect(lat).toBeLessThanOrEqual(90);
      }
    }
  });
});

describe("travelFootprintService", () => {
  describe("calculateHaversineKm", () => {
    it("returns 0 for identical coordinates and handles non-finite inputs", () => {
      expect(calculateHaversineKm(25.0797, 121.2342, 25.0797, 121.2342)).toBe(0);
      expect(calculateHaversineKm(Number.NaN, 121, 35, 140)).toBe(0);
    });

    it("computes accurate great-circle distance for TPE-NRT and TPE-LAX", () => {
      const tpeNrt = calculateHaversineKm(25.0797, 121.2342, 35.772, 140.3929);
      expect(tpeNrt).toBeGreaterThan(2140);
      expect(tpeNrt).toBeLessThan(2220);

      const tpeLax = calculateHaversineKm(25.0797, 121.2342, 33.9416, -118.4085);
      expect(tpeLax).toBeGreaterThan(10800);
      expect(tpeLax).toBeLessThan(11050);
    });
  });

  describe("aggregateTravelFootprint", () => {
    it("returns empty stats and collections when trips list is empty", () => {
      const result = aggregateTravelFootprint([]);
      expect(result.pins).toEqual([]);
      expect(result.arcs).toEqual([]);
      expect(result.countries).toEqual([]);
      expect(result.stats).toEqual({
        totalTrips: 0,
        totalFlights: 0,
        totalDistanceKm: 0,
        earthLaps: 0,
        totalAirports: 0,
        totalPlaces: 0,
        totalCountries: 0,
        availableYears: [],
      });
    });

    it("aggregates multiple trips, dedupes arcs, and computes earthLaps", () => {
      const trip1 = makeTrip({
        id: "t1",
        name: "Tokyo Spring",
        startDate: "2025-04-01",
        endDate: "2025-04-06",
        flights: [
          {
            id: "f1",
            user_id: "u1",
            traveler_name: "Alice",
            outbound: makeSegment("TPE", "NRT"),
            inbound: makeSegment("NRT", "TPE"),
            price: 15000,
            currency: Currency.TWD,
            cabinClass: "Economy",
            baggage: {
              carryOn: { count: 1, weight: "7kg" },
              checked: { count: 1, weight: "23kg" },
            },
          },
        ],
      });

      const trip2 = makeTrip({
        id: "t2",
        name: "Tokyo Autumn",
        startDate: "2024-11-10",
        endDate: "2024-11-15",
        flights: [
          {
            id: "f2",
            user_id: "u1",
            traveler_name: "Alice",
            outbound: makeSegment("tpe", "nrt"),
            price: 14000,
            currency: Currency.TWD,
            cabinClass: "Economy",
            baggage: {
              carryOn: { count: 1, weight: "7kg" },
              checked: { count: 1, weight: "23kg" },
            },
          },
        ],
      });

      const result = aggregateTravelFootprint([trip1, trip2]);

      expect(result.stats.totalTrips).toBe(2);
      expect(result.stats.totalFlights).toBe(3);
      expect(result.stats.totalAirports).toBe(2);
      expect(result.stats.availableYears).toEqual([2025, 2024]);

      expect(result.arcs).toHaveLength(1);
      expect(result.arcs[0].flightCount).toBe(3);
      expect(result.arcs[0].tripIds).toEqual(["t1", "t2"]);
      expect(result.arcs[0].tripNames).toEqual(["Tokyo Spring", "Tokyo Autumn"]);

      const singleLegDist = calculateHaversineKm(25.0797, 121.2342, 35.772, 140.3929);
      expect(result.stats.totalDistanceKm).toBe(Math.round(singleLegDist * 3));
      expect(result.stats.earthLaps).toBeCloseTo(
        result.stats.totalDistanceKm / 40075,
        8
      );
    });

    it("extracts multi-leg flight segments and skips unknown IATA codes safely", () => {
      const multiLegTrip = makeTrip({
        id: "t-canada",
        name: "Yellowknife Aurora",
        startDate: "2025-12-20",
        endDate: "2026-01-03",
        destination: "Yellowknife",
        flights: [
          {
            id: "f-ca",
            user_id: "u1",
            traveler_name: "Bob",
            outbound: makeSegment("TPE", "YZF", [
              makeSegment("TPE", "YVR"),
              makeSegment("YVR", "YZF"),
            ]),
            inbound: makeSegment("YZF", "TPE", [
              makeSegment("YZF", "YVR"),
              makeSegment("YVR", "ZZZ"), // unknown destination should not crash or form arc
            ]),
            price: 45000,
            currency: Currency.TWD,
            cabinClass: "Economy",
            baggage: {
              carryOn: { count: 1, weight: "7kg" },
              checked: { count: 2, weight: "23kg" },
            },
          },
        ],
      });

      const result = aggregateTravelFootprint([multiLegTrip]);

      // 3 valid legs: TPE->YVR, YVR->YZF, YZF->YVR
      expect(result.stats.totalFlights).toBe(3);
      expect(result.stats.totalAirports).toBe(3);
      expect(result.stats.availableYears).toEqual([2026, 2025]);
      expect(result.arcs).toHaveLength(2); // TPE-YVR and YVR-YZF
      const yvrPin = result.pins.find((p) => p.code === "YVR");
      expect(yvrPin).toBeDefined();
      expect(yvrPin!.visitCount).toBe(4);
    });

    it("filters trips by yearFilter while preserving full availableYears", () => {
      const trip2023 = makeTrip({
        id: "t23",
        name: "Zurich 2023",
        startDate: "2023-07-01",
        endDate: "2023-07-10",
        flights: [
          {
            id: "f23",
            user_id: "u1",
            traveler_name: "Alice",
            outbound: makeSegment("TPE", "ZRH"),
            price: 38000,
            currency: Currency.TWD,
            cabinClass: "Economy",
            baggage: {
              carryOn: { count: 1, weight: "7kg" },
              checked: { count: 1, weight: "23kg" },
            },
          },
        ],
      });
      const trip2025 = makeTrip({
        id: "t25",
        name: "Fukuoka 2025",
        startDate: "2025-03-10",
        endDate: "2025-03-14",
        flights: [
          {
            id: "f25",
            user_id: "u1",
            traveler_name: "Alice",
            outbound: makeSegment("TPE", "FUK"),
            price: 11000,
            currency: Currency.TWD,
            cabinClass: "Economy",
            baggage: {
              carryOn: { count: 1, weight: "7kg" },
              checked: { count: 1, weight: "23kg" },
            },
          },
        ],
      });

      const filtered2023 = aggregateTravelFootprint([trip2023, trip2025], 2023);
      expect(filtered2023.stats.totalTrips).toBe(1);
      expect(filtered2023.stats.totalFlights).toBe(1);
      expect(filtered2023.stats.availableYears).toEqual([2025, 2023]);
      expect(filtered2023.pins.map((p) => p.code).sort()).toEqual(["TPE", "ZRH"]);

      const allYears = aggregateTravelFootprint([trip2023, trip2025], "all");
      expect(allYears.stats.totalTrips).toBe(2);
      expect(allYears.stats.totalFlights).toBe(2);
    });

    it("clusters nearby itinerary places within ~35km and filters Null Island / invalid coords", () => {
      const trip = makeTrip({
        id: "t-places",
        name: "Japan Grand Tour",
        itinerary: [
          {
            date: "2025-04-01",
            items: [
              // Tokyo cluster (~5-10km apart)
              {
                id: "i1",
                time: "10:00",
                placeName: "Tokyo Tower",
                lat: 35.6586,
                lng: 139.7454,
                type: "Place",
                date: "2025-04-01",
              },
              {
                id: "i2",
                time: "14:00",
                placeName: "Senso-ji",
                lat: 35.7148,
                lng: 139.7967,
                type: "Place",
                date: "2025-04-01",
              },
              {
                id: "i3",
                time: "18:00",
                placeName: "Shinjuku Ramen",
                lat: 35.6938,
                lng: 139.7034,
                type: "Food",
                date: "2025-04-01",
              },
              // Null Island should be filtered out
              {
                id: "i-null",
                time: "19:00",
                placeName: "Null Island Bug",
                lat: 0,
                lng: 0,
                type: "Place",
                date: "2025-04-01",
              },
              // Invalid coordinates should be filtered out
              {
                id: "i-nan",
                time: "20:00",
                placeName: "Missing Coords",
                lat: Number.NaN,
                lng: 135,
                type: "Place",
                date: "2025-04-01",
              },
            ],
          },
          {
            date: "2025-04-03",
            items: [
              // Osaka (~400km from Tokyo -> separate cluster)
              {
                id: "i4",
                time: "11:00",
                placeName: "Osaka Castle",
                lat: 34.6873,
                lng: 135.5262,
                type: "Place",
                date: "2025-04-03",
              },
            ],
          },
        ],
      });

      const result = aggregateTravelFootprint([trip]);
      const placePins = result.pins.filter((p) => p.kind === "place");

      expect(result.stats.totalPlaces).toBe(2);
      expect(placePins).toHaveLength(2);

      const tokyoPin = placePins.find((p) => p.label === "Tokyo Tower");
      const osakaPin = placePins.find((p) => p.label === "Osaka Castle");

      expect(tokyoPin).toBeDefined();
      expect(tokyoPin!.visitCount).toBe(3);
      expect(tokyoPin!.tripIds).toEqual(["t-places"]);

      expect(osakaPin).toBeDefined();
      expect(osakaPin!.visitCount).toBe(1);
    });

    it("derives deduplicated countries from flight airports and falls back to destination for flightless trips", () => {
      const jpTrip = makeTrip({
        id: "t-jp",
        name: "Tokyo & Osaka",
        destination: "東京",
        startDate: "2025-04-01",
        endDate: "2025-04-06",
        flights: [
          {
            id: "f-jp",
            user_id: "u1",
            traveler_name: "Alice",
            outbound: makeSegment("TPE", "NRT"),
            inbound: makeSegment("KIX", "TPE"),
            price: 16000,
            currency: Currency.TWD,
            cabinClass: "Economy",
            baggage: {
              carryOn: { count: 1, weight: "7kg" },
              checked: { count: 1, weight: "23kg" },
            },
          },
        ],
      });

      const chLayoverTrip = makeTrip({
        id: "t-ch",
        name: "Geneva Ski",
        destination: "Geneva",
        startDate: "2024-12-10",
        endDate: "2024-12-20",
        flights: [
          {
            id: "f-ch",
            user_id: "u1",
            traveler_name: "Alice",
            outbound: makeSegment("TPE", "GVA", [
              makeSegment("TPE", "DXB"),
              makeSegment("DXB", "GVA"),
            ]),
            price: 42000,
            currency: Currency.TWD,
            cabinClass: "Economy",
            baggage: {
              carryOn: { count: 1, weight: "7kg" },
              checked: { count: 2, weight: "23kg" },
            },
          },
        ],
      });

      const krRoadTrip = makeTrip({
        id: "t-kr",
        name: "Seoul Weekend",
        destination: "韓國首爾",
        startDate: "2025-09-01",
        endDate: "2025-09-04",
        flights: [],
      });

      const result = aggregateTravelFootprint([jpTrip, chLayoverTrip, krRoadTrip]);

      // TW (3), JP (2), AE (2), CH (1), KR (1)
      expect(result.stats.totalCountries).toBe(5);
      expect(result.countries.map((c) => c.code)).toEqual(["TW", "AE", "JP", "CH", "KR"]);

      const jp = result.countries.find((c) => c.code === "JP")!;
      expect(jp).toMatchObject({
        code: "JP",
        nameZh: "日本",
        nameEn: "Japan",
        airportCodes: ["NRT", "KIX"],
        tripIds: ["t-jp"],
        visitCount: 2,
      });

      const kr = result.countries.find((c) => c.code === "KR")!;
      expect(kr).toMatchObject({
        code: "KR",
        nameZh: "韓國",
        nameEn: "South Korea",
        airportCodes: [],
        tripIds: ["t-kr"],
        visitCount: 1,
      });

      const only2024 = aggregateTravelFootprint([jpTrip, chLayoverTrip, krRoadTrip], 2024);
      expect(only2024.stats.totalCountries).toBe(3);
      expect(only2024.countries.map((c) => c.code).sort()).toEqual(["AE", "CH", "TW"]);
    });
  });

  describe("3D orthographic projection & great-circle arcs", () => {
    it("latLngToVec3 maps geographic coordinates onto a sphere of given radius", () => {
      const [x0, y0, z0] = latLngToVec3(0, 0, 100);
      expect(x0).toBeCloseTo(0, 6);
      expect(y0).toBeCloseTo(0, 6);
      expect(z0).toBeCloseTo(100, 6);

      const [xn, yn, zn] = latLngToVec3(90, 0, 100);
      expect(xn).toBeCloseTo(0, 6);
      expect(yn).toBeCloseTo(100, 6);
      expect(zn).toBeCloseTo(0, 6);
    });

    it("projectOrthographic distinguishes front vs back hemisphere and rotates cleanly", () => {
      const front = projectOrthographic(0, 0, 0, 0, 100, 200, 150);
      expect(front.visible).toBe(true);
      expect(front.x).toBeCloseTo(200, 6);
      expect(front.y).toBeCloseTo(150, 6);
      expect(front.z).toBeCloseTo(100, 6);

      const back = projectOrthographic(0, 180, 0, 0, 100, 200, 150);
      expect(back.visible).toBe(false);
      expect(back.z).toBeCloseTo(-100, 6);

      // Moving north (lat > 0) moves up on canvas (y < cy); moving east (lng > 0) moves right (x > cx)
      const northEast = projectOrthographic(30, 30, 0, 0, 100, 200, 150);
      expect(northEast.visible).toBe(true);
      expect(northEast.x).toBeGreaterThan(200);
      expect(northEast.y).toBeLessThan(150);

      // Centering on Taipei puts Taipei at (cx, cy) and its near-antipode (Buenos Aires) on back side
      const yawTpe = (121.2342 * Math.PI) / 180;
      const pitchTpe = (25.0797 * Math.PI) / 180;
      const tpeProj = projectOrthographic(
        25.0797,
        121.2342,
        yawTpe,
        pitchTpe,
        120,
        160,
        160
      );
      expect(tpeProj.visible).toBe(true);
      expect(tpeProj.x).toBeCloseTo(160, 5);
      expect(tpeProj.y).toBeCloseTo(160, 5);
      expect(tpeProj.z).toBeCloseTo(120, 5);

      const bueProj = projectOrthographic(
        -34.6037,
        -58.3816,
        yawTpe,
        pitchTpe,
        120,
        160,
        160
      );
      expect(bueProj.visible).toBe(false);
    });

    it("sampleGreatCircleArc3D produces great-circle path with sinusoidal midpoint lift", () => {
      const arc = sampleGreatCircleArc3D(25.0797, 121.2342, 49.1967, -123.1815, 20, 0.18);
      expect(arc).toHaveLength(21);

      const start = arc[0];
      const mid = arc[10];
      const end = arc[20];

      expect(start.lat).toBeCloseTo(25.0797, 4);
      expect(start.lng).toBeCloseTo(121.2342, 4);
      expect(start.altitude).toBe(0);

      expect(end.lat).toBeCloseTo(49.1967, 4);
      expect(end.lng).toBeCloseTo(-123.1815, 4);
      expect(end.altitude).toBe(0);

      // Midpoint achieves peak altitude and arcs north of both endpoints over the North Pacific (~54 deg N)
      expect(mid.altitude).toBeCloseTo(0.18, 6);
      expect(mid.lat).toBeGreaterThan(52);
      expect(mid.altitude).toBeGreaterThan(arc[5].altitude);
      expect(mid.altitude).toBeGreaterThan(arc[15].altitude);
    });

    it("sampleGreatCircleArc3D handles zero-length and antipodal arcs without NaN", () => {
      const samePoint = sampleGreatCircleArc3D(25, 121, 25, 121, 8, 0.15);
      expect(samePoint).toHaveLength(9);
      for (const pt of samePoint) {
        expect(Number.isFinite(pt.lat)).toBe(true);
        expect(Number.isFinite(pt.lng)).toBe(true);
        expect(pt.altitude).toBe(0);
      }

      const antipodal = sampleGreatCircleArc3D(0, 0, 0, 180, 10, 0.2);
      expect(antipodal).toHaveLength(11);
      expect(antipodal[5].altitude).toBeCloseTo(0.2, 6);
      for (const pt of antipodal) {
        expect(Number.isFinite(pt.lat)).toBe(true);
        expect(Number.isFinite(pt.lng)).toBe(true);
      }
    });
  });
});
