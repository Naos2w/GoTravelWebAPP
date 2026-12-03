import { describe, it, expect } from "vitest";
import { Currency, FlightSegment, Trip } from "../../src/types";
import { extractPassportStamps } from "../../src/features/trips/services/passportStampService";

const makeSegment = (
  overrides: Partial<FlightSegment> & Pick<FlightSegment, "departureAirport" | "arrivalAirport">
): FlightSegment => ({
  airline: "EVA Air",
  flightNumber: "BR198",
  departureTime: "2025-04-01T08:50:00",
  arrivalTime: "2025-04-01T13:15:00",
  ...overrides,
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

describe("passportStampService", () => {
  it("returns 0 stamps for trips without flights even when itinerary and destination exist", () => {
    const roadTrip = makeTrip({
      id: "trip-no-flight",
      name: "Swiss Rail",
      destination: "瑞士日內瓦",
      flights: [],
      itinerary: [
        {
          date: "2025-04-01",
          items: [
            {
              id: "item-1",
              time: "10:00",
              placeName: "Jet d'Eau",
              lat: 46.2074,
              lng: 6.1559,
              type: "Place",
              date: "2025-04-01",
            },
          ],
        },
      ],
    });

    expect(extractPassportStamps([roadTrip], new Date(2026, 0, 1))).toEqual([]);
    expect(extractPassportStamps([], new Date(2026, 0, 1))).toEqual([]);
  });

  it("emits ONLY foreign arrival and departure stamps for TPE -> CTS outbound + CTS -> TPE inbound (no TPE stamps)", () => {
    const trip = makeTrip({
      id: "trip-cts",
      name: "Hokkaido Winter",
      destination: "Sapporo, Japan",
      flights: [
        {
          id: "f-cts",
          user_id: "u1",
          traveler_name: "Alice",
          outbound: makeSegment({
            airline: "EVA Air",
            flightNumber: "BR116",
            departureAirport: "tpe",
            arrivalAirport: "cts",
            departureTime: "2025-04-01T09:30:00",
            arrivalTime: "2025-04-01T14:15:00",
          }),
          inbound: makeSegment({
            airline: "EVA Air",
            flightNumber: "BR115",
            departureAirport: "CTS",
            arrivalAirport: "TPE",
            departureTime: "2025-04-05T15:20:00",
            arrivalTime: "2025-04-05T18:55:00",
          }),
          price: 18500,
          currency: Currency.TWD,
          cabinClass: "Economy",
          baggage: {
            carryOn: { count: 1, weight: "7kg" },
            checked: { count: 1, weight: "23kg" },
          },
        },
      ],
    });

    const stamps = extractPassportStamps([trip], new Date(2026, 0, 1));
    expect(stamps).toHaveLength(2);

    expect(stamps.map((s) => `${s.kind}:${s.airportCode}`)).toEqual([
      "arrival:CTS",
      "departure:CTS",
    ]);
    expect(stamps.some((s) => s.airportCode === "TPE")).toBe(false);

    expect(stamps[0]).toMatchObject({
      kind: "arrival",
      airportCode: "CTS",
      countryCode: "JP",
      countryNameZh: "日本",
      countryNameEn: "Japan",
      date: "2025-04-01",
      time: "14:15",
      flightNumber: "BR116",
      airline: "EVA Air",
      tripId: "trip-cts",
      tripName: "Hokkaido Winter",
      isStamped: true,
    });

    expect(stamps[1]).toMatchObject({
      kind: "departure",
      airportCode: "CTS",
      countryCode: "JP",
      countryNameZh: "日本",
      countryNameEn: "Japan",
      date: "2025-04-05",
      time: "15:20",
      flightNumber: "BR115",
      airline: "EVA Air",
      tripId: "trip-cts",
      tripName: "Hokkaido Winter",
      isStamped: true,
    });
  });

  it("omits home country and airside layover hubs for TPE -> DXB -> GVA and ZRH -> DXB -> TPE", () => {
    const trip = makeTrip({
      id: "trip-ch",
      name: "Swiss Grand Tour",
      destination: "Switzerland",
      flights: [
        {
          id: "f-ch",
          user_id: "u1",
          traveler_name: "Bob",
          outbound: makeSegment({
            airline: "Emirates",
            flightNumber: "EK367 / EK089",
            departureAirport: "TPE",
            arrivalAirport: "GVA",
            departureTime: "2025-12-01T23:55:00",
            arrivalTime: "2025-12-02T14:20:00",
            segments: [
              makeSegment({
                airline: "Emirates",
                flightNumber: "EK367",
                departureAirport: "TPE",
                arrivalAirport: "DXB",
                departureTime: "2025-12-01T23:55:00",
                arrivalTime: "2025-12-02T05:35:00",
              }),
              makeSegment({
                airline: "Emirates",
                flightNumber: "EK089",
                departureAirport: "DXB",
                arrivalAirport: "GVA",
                departureTime: "2025-12-02T08:40:00",
                arrivalTime: "2025-12-02T14:20:00",
              }),
            ],
          }),
          inbound: makeSegment({
            airline: "Emirates",
            flightNumber: "EK088 / EK366",
            departureAirport: "ZRH",
            arrivalAirport: "TPE",
            departureTime: "2025-12-10T14:35:00",
            arrivalTime: "2025-12-11T14:40:00",
            segments: [
              makeSegment({
                airline: "Emirates",
                flightNumber: "EK088",
                departureAirport: "ZRH",
                arrivalAirport: "DXB",
                departureTime: "2025-12-10T14:35:00",
                arrivalTime: "2025-12-10T23:45:00",
              }),
              makeSegment({
                airline: "Emirates",
                flightNumber: "EK366",
                departureAirport: "DXB",
                arrivalAirport: "TPE",
                departureTime: "2025-12-11T03:40:00",
                arrivalTime: "2025-12-11T14:40:00",
              }),
            ],
          }),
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

    const stamps = extractPassportStamps([trip], new Date(2026, 0, 1));
    expect(stamps).toHaveLength(2);

    expect(
      stamps.map((s) => ({
        kind: s.kind,
        airport: s.airportCode,
        country: s.countryCode,
        flightNumber: s.flightNumber,
      }))
    ).toEqual([
      { kind: "arrival", airport: "GVA", country: "CH", flightNumber: "EK089" },
      { kind: "departure", airport: "ZRH", country: "CH", flightNumber: "EK088" },
    ]);

    expect(stamps.some((s) => s.airportCode === "TPE" || s.airportCode === "DXB")).toBe(false);
    expect(stamps[0].countryNameZh).toBe("瑞士");
  });

  it("emits 0 stamps for domestic flights (TPE -> KHH and HND -> CTS)", () => {
    const domesticTaiwan = makeTrip({
      id: "trip-tw-domestic",
      name: "Kaohsiung Weekend",
      flights: [
        {
          id: "f-tw",
          user_id: "u1",
          traveler_name: "Alice",
          outbound: makeSegment({
            flightNumber: "AE331",
            departureAirport: "TPE",
            arrivalAirport: "KHH",
            departureTime: "2025-05-01T08:00:00",
            arrivalTime: "2025-05-01T09:05:00",
          }),
          inbound: makeSegment({
            flightNumber: "AE332",
            departureAirport: "KHH",
            arrivalAirport: "TPE",
            departureTime: "2025-05-03T18:00:00",
            arrivalTime: "2025-05-03T19:05:00",
          }),
          price: 4000,
          currency: Currency.TWD,
          cabinClass: "Economy",
          baggage: {
            carryOn: { count: 1, weight: "7kg" },
            checked: { count: 1, weight: "20kg" },
          },
        },
      ],
    });

    const domesticJapan = makeTrip({
      id: "trip-jp-domestic",
      name: "Tokyo to Sapporo",
      flights: [
        {
          id: "f-jp-dom",
          user_id: "u1",
          traveler_name: "Alice",
          outbound: makeSegment({
            airline: "ANA",
            flightNumber: "NH051",
            departureAirport: "HND",
            arrivalAirport: "CTS",
            departureTime: "2025-06-10T07:00:00",
            arrivalTime: "2025-06-10T08:35:00",
          }),
          inbound: makeSegment({
            airline: "ANA",
            flightNumber: "NH054",
            departureAirport: "CTS",
            arrivalAirport: "HND",
            departureTime: "2025-06-12T10:30:00",
            arrivalTime: "2025-06-12T12:10:00",
          }),
          price: 9000,
          currency: Currency.TWD,
          cabinClass: "Economy",
          baggage: {
            carryOn: { count: 1, weight: "7kg" },
            checked: { count: 1, weight: "20kg" },
          },
        },
      ],
    });

    expect(extractPassportStamps([domesticTaiwan, domesticJapan], new Date(2026, 0, 1))).toEqual([]);
  });

  it("falls back to inbound destination for homeCountry when outbound is absent, and handles onward foreign inbound", () => {
    const inboundOnlyTrip = makeTrip({
      id: "trip-inbound-only",
      flights: [
        {
          id: "f-in-only",
          user_id: "u1",
          traveler_name: "Alice",
          outbound: undefined as unknown as FlightSegment,
          inbound: makeSegment({
            flightNumber: "BR115",
            departureAirport: "CTS",
            arrivalAirport: "TPE",
            departureTime: "2025-07-05T15:20:00",
            arrivalTime: "2025-07-05T18:55:00",
          }),
          price: 10000,
          currency: Currency.TWD,
          cabinClass: "Economy",
          baggage: {
            carryOn: { count: 1, weight: "7kg" },
            checked: { count: 1, weight: "23kg" },
          },
        },
      ],
    });

    const inboundOnlyStamps = extractPassportStamps([inboundOnlyTrip], new Date(2026, 0, 1));
    expect(inboundOnlyStamps.map((s) => `${s.kind}:${s.airportCode}`)).toEqual(["departure:CTS"]);

    const onwardForeignTrip = makeTrip({
      id: "trip-onward",
      flights: [
        {
          id: "f-onward",
          user_id: "u1",
          traveler_name: "Alice",
          outbound: makeSegment({
            flightNumber: "EK367",
            departureAirport: "TPE",
            arrivalAirport: "ZRH",
            departureTime: "2025-08-01T08:00:00",
            arrivalTime: "2025-08-01T19:00:00",
          }),
          inbound: makeSegment({
            flightNumber: "LX318",
            departureAirport: "ZRH",
            arrivalAirport: "LHR",
            departureTime: "2025-08-05T10:00:00",
            arrivalTime: "2025-08-05T10:50:00",
          }),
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

    const onwardStamps = extractPassportStamps([onwardForeignTrip], new Date(2026, 0, 1));
    expect(onwardStamps.map((s) => `${s.kind}:${s.airportCode}`)).toEqual([
      "arrival:ZRH",
      "departure:ZRH",
      "arrival:LHR",
    ]);
  });

  it("gates isStamped by comparing arrival/departure time against now and sorts chronologically", () => {
    const pastTrip = makeTrip({
      id: "trip-past",
      name: "Seoul 2025",
      flights: [
        {
          id: "f-past",
          user_id: "u1",
          traveler_name: "Alice",
          outbound: makeSegment({
            flightNumber: "KE186",
            departureAirport: "TPE",
            arrivalAirport: "ICN",
            departureTime: "2025-11-10T10:00:00",
            arrivalTime: "2025-11-10T13:30:00",
          }),
          price: 12000,
          currency: Currency.TWD,
          cabinClass: "Economy",
          baggage: {
            carryOn: { count: 1, weight: "7kg" },
            checked: { count: 1, weight: "23kg" },
          },
        },
      ],
    });

    const futureTrip = makeTrip({
      id: "trip-future",
      name: "London 2027",
      flights: [
        {
          id: "f-future",
          user_id: "u1",
          traveler_name: "Alice",
          outbound: makeSegment({
            flightNumber: "BR067",
            departureAirport: "TPE",
            arrivalAirport: "LHR",
            departureTime: "2027-06-15T09:00:00",
            arrivalTime: "2027-06-15T16:30:00",
          }),
          inbound: makeSegment({
            flightNumber: "BR068",
            departureAirport: "LHR",
            arrivalAirport: "TPE",
            departureTime: "2027-06-22T21:00:00",
            arrivalTime: "2027-06-23T18:00:00",
          }),
          price: 48000,
          currency: Currency.TWD,
          cabinClass: "Economy",
          baggage: {
            carryOn: { count: 1, weight: "7kg" },
            checked: { count: 2, weight: "23kg" },
          },
        },
      ],
    });

    const cutoffTrip = makeTrip({
      id: "trip-cutoff",
      name: "Osaka Same Day",
      flights: [
        {
          id: "f-cutoff",
          user_id: "u1",
          traveler_name: "Alice",
          outbound: makeSegment({
            flightNumber: "JX820",
            departureAirport: "TPE",
            arrivalAirport: "KIX",
            departureTime: "2026-05-01T08:00:00",
            arrivalTime: "2026-05-01T11:40:00",
          }),
          inbound: makeSegment({
            flightNumber: "JX821",
            departureAirport: "KIX",
            arrivalAirport: "TPE",
            departureTime: "2026-05-01T08:30:00",
            arrivalTime: "2026-05-01T10:30:00",
          }),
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

    // now = 2026-05-01 09:00 local -> 08:30 departure is stamped, 11:40 arrival and 2027 flights are scheduled
    const now = new Date(2026, 4, 1, 9, 0, 0);
    const stamps = extractPassportStamps([futureTrip, cutoffTrip, pastTrip], now);

    expect(stamps.map((s) => `${s.tripId}:${s.kind}:${s.airportCode}:${s.isStamped}`)).toEqual([
      "trip-past:arrival:ICN:true",
      "trip-cutoff:departure:KIX:true",
      "trip-cutoff:arrival:KIX:false",
      "trip-future:arrival:LHR:false",
      "trip-future:departure:LHR:false",
    ]);
  });

  it("assigns deterministic shape, kind-matched inkTone, and rotationDeg within [-6, 6]", () => {
    const trip = makeTrip({
      id: "trip-style",
      flights: [
        {
          id: "f-style",
          user_id: "u1",
          traveler_name: "Alice",
          outbound: makeSegment({
            departureAirport: "TPE",
            arrivalAirport: "GVA",
            segments: [
              makeSegment({
                departureAirport: "TPE",
                arrivalAirport: "SIN",
                departureTime: "2025-02-01T08:00:00",
                arrivalTime: "2025-02-01T12:30:00",
              }),
              makeSegment({
                departureAirport: "SIN",
                arrivalAirport: "GVA",
                departureTime: "2025-02-01T14:00:00",
                arrivalTime: "2025-02-01T21:00:00",
              }),
            ],
          }),
          inbound: makeSegment({
            departureAirport: "GVA",
            arrivalAirport: "TPE",
            departureTime: "2025-02-10T10:00:00",
            arrivalTime: "2025-02-11T08:00:00",
          }),
          price: 35000,
          currency: Currency.TWD,
          cabinClass: "Economy",
          baggage: {
            carryOn: { count: 1, weight: "7kg" },
            checked: { count: 1, weight: "23kg" },
          },
        },
      ],
    });

    const now = new Date(2026, 0, 1);
    const firstRun = extractPassportStamps([trip], now);
    const secondRun = extractPassportStamps([trip], now);

    expect(firstRun).toEqual(secondRun);
    expect(firstRun).toHaveLength(2);

    for (const stamp of firstRun) {
      expect(["rect", "oval", "round", "oct"]).toContain(stamp.shape);
      expect(stamp.rotationDeg).toBeGreaterThanOrEqual(-6);
      expect(stamp.rotationDeg).toBeLessThanOrEqual(6);

      if (stamp.kind === "departure") {
        expect(["blue", "indigo"]).toContain(stamp.inkTone);
      } else {
        expect(["green", "red"]).toContain(stamp.inkTone);
      }
    }
  });
});
