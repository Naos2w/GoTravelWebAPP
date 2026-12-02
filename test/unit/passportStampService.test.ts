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

  it("emits departure and arrival stamps for single-leg outbound and inbound flights", () => {
    const trip = makeTrip({
      id: "trip-jp",
      name: "Tokyo Spring",
      flights: [
        {
          id: "f-jp",
          user_id: "u1",
          traveler_name: "Alice",
          outbound: makeSegment({
            airline: "EVA Air",
            flightNumber: "BR198",
            departureAirport: "tpe",
            arrivalAirport: "nrt",
            departureTime: "2025-04-01T08:50:00",
            arrivalTime: "2025-04-01T13:15:00",
          }),
          inbound: makeSegment({
            airline: "EVA Air",
            flightNumber: "BR197",
            departureAirport: "NRT",
            arrivalAirport: "TPE",
            departureTime: "2025-04-05T14:15:00",
            arrivalTime: "2025-04-05T17:05:00",
          }),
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

    const stamps = extractPassportStamps([trip], new Date(2026, 0, 1));
    expect(stamps).toHaveLength(4);

    expect(stamps.map((s) => `${s.kind}:${s.airportCode}`)).toEqual([
      "departure:TPE",
      "arrival:NRT",
      "departure:NRT",
      "arrival:TPE",
    ]);

    expect(stamps[0]).toMatchObject({
      kind: "departure",
      airportCode: "TPE",
      countryCode: "TW",
      countryNameZh: "台灣",
      countryNameEn: "Taiwan",
      date: "2025-04-01",
      time: "08:50",
      flightNumber: "BR198",
      airline: "EVA Air",
      tripId: "trip-jp",
      tripName: "Tokyo Spring",
      isStamped: true,
    });

    expect(stamps[1]).toMatchObject({
      kind: "arrival",
      airportCode: "NRT",
      countryCode: "JP",
      countryNameZh: "日本",
      countryNameEn: "Japan",
      date: "2025-04-01",
      time: "13:15",
      flightNumber: "BR198",
      isStamped: true,
    });
  });

  it("emits departure, transit (at layover), and arrival for multi-leg segments without false layover arrivals", () => {
    const trip = makeTrip({
      id: "trip-ch",
      name: "Geneva Winter",
      destination: "Geneva",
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
    expect(stamps).toHaveLength(3);

    expect(stamps.map((s) => ({ kind: s.kind, airport: s.airportCode, country: s.countryCode }))).toEqual([
      { kind: "departure", airport: "TPE", country: "TW" },
      { kind: "transit", airport: "DXB", country: "AE" },
      { kind: "arrival", airport: "GVA", country: "CH" },
    ]);

    expect(stamps[1].inkTone).toBe("indigo");
    expect(stamps[1].countryNameZh).toBe("阿聯酋");
  });

  it("gates isStamped by comparing flight date/time against now and sorts chronologically", () => {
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

    // now = 2026-05-01 09:00 local -> cutoff departure (08:00) is stamped, arrival (11:40) is scheduled
    const now = new Date(2026, 4, 1, 9, 0, 0);
    const stamps = extractPassportStamps([futureTrip, cutoffTrip, pastTrip], now);

    expect(stamps.map((s) => `${s.tripId}:${s.kind}:${s.isStamped}`)).toEqual([
      "trip-past:departure:true",
      "trip-past:arrival:true",
      "trip-cutoff:departure:true",
      "trip-cutoff:arrival:false",
      "trip-future:departure:false",
      "trip-future:arrival:false",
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
    expect(firstRun).toHaveLength(3);

    for (const stamp of firstRun) {
      expect(["rect", "oval", "round", "oct"]).toContain(stamp.shape);
      expect(stamp.rotationDeg).toBeGreaterThanOrEqual(-6);
      expect(stamp.rotationDeg).toBeLessThanOrEqual(6);

      if (stamp.kind === "departure") {
        expect(["blue", "indigo"]).toContain(stamp.inkTone);
      } else if (stamp.kind === "arrival") {
        expect(["green", "red"]).toContain(stamp.inkTone);
      } else {
        expect(stamp.inkTone).toBe("indigo");
      }
    }
  });
});
