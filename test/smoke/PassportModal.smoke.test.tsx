import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { PassportModal } from "../../src/features/trips/PassportModal";
import { LocalizationProvider } from "../../src/shared/contexts/LocalizationContext";
import { Currency, Trip } from "../../src/types";

const REFERENCE_NOW = new Date("2026-06-01T12:00:00Z");

const mixedTrips: Trip[] = [
  {
    id: "trip-swiss-2025",
    user_id: "user-1",
    name: "Switzerland Alpine Rail",
    destination: "Geneva, Switzerland",
    startDate: "2025-09-10",
    endDate: "2025-09-18",
    expenses: [],
    checklist: [],
    itinerary: [],
    flights: [
      {
        id: "fl-ch",
        user_id: "user-1",
        traveler_name: "Alex",
        price: 38000,
        currency: Currency.TWD,
        cabinClass: "Economy",
        baggage: {
          carryOn: { count: 1, weight: "7" },
          checked: { count: 1, weight: "30" },
        },
        outbound: {
          airline: "Emirates",
          flightNumber: "EK367 / EK089",
          departureAirport: "TPE",
          arrivalAirport: "GVA",
          departureTime: "2025-09-10T23:35",
          arrivalTime: "2025-09-11T13:15",
          segments: [
            {
              airline: "Emirates",
              flightNumber: "EK367",
              departureAirport: "TPE",
              arrivalAirport: "DXB",
              departureTime: "2025-09-10T23:35",
              arrivalTime: "2025-09-11T04:15",
            },
            {
              airline: "Emirates",
              flightNumber: "EK089",
              departureAirport: "DXB",
              arrivalAirport: "GVA",
              departureTime: "2025-09-11T08:30",
              arrivalTime: "2025-09-11T13:15",
            },
          ],
        },
        inbound: {
          airline: "Emirates",
          flightNumber: "EK088 / EK366",
          departureAirport: "ZRH",
          arrivalAirport: "TPE",
          departureTime: "2025-09-18T14:35",
          arrivalTime: "2025-09-19T14:40",
          segments: [
            {
              airline: "Emirates",
              flightNumber: "EK088",
              departureAirport: "ZRH",
              arrivalAirport: "DXB",
              departureTime: "2025-09-18T14:35",
              arrivalTime: "2025-09-18T23:45",
            },
            {
              airline: "Emirates",
              flightNumber: "EK366",
              departureAirport: "DXB",
              arrivalAirport: "TPE",
              departureTime: "2025-09-19T03:40",
              arrivalTime: "2025-09-19T14:40",
            },
          ],
        },
      },
    ],
  },
  {
    id: "trip-hokkaido-2027",
    user_id: "user-1",
    name: "Hokkaido Winter Escape",
    destination: "Sapporo, Japan",
    startDate: "2027-04-02",
    endDate: "2027-04-07",
    expenses: [],
    checklist: [],
    itinerary: [],
    flights: [
      {
        id: "fl-jp",
        user_id: "user-1",
        traveler_name: "Alex",
        price: 18500,
        currency: Currency.TWD,
        cabinClass: "Economy",
        baggage: {
          carryOn: { count: 1, weight: "7" },
          checked: { count: 1, weight: "23" },
        },
        outbound: {
          airline: "EVA Air",
          flightNumber: "BR116",
          departureAirport: "TPE",
          arrivalAirport: "CTS",
          departureTime: "2027-04-02T09:30",
          arrivalTime: "2027-04-02T14:15",
        },
        inbound: {
          airline: "EVA Air",
          flightNumber: "BR115",
          departureAirport: "CTS",
          arrivalAirport: "TPE",
          departureTime: "2027-04-07T15:20",
          arrivalTime: "2027-04-07T18:55",
        },
      },
    ],
  },
];

const flightlessTrips: Trip[] = [
  {
    id: "trip-road-2026",
    user_id: "user-1",
    name: "Hualien Weekend Drive",
    destination: "Hualien, Taiwan",
    startDate: "2026-05-01",
    endDate: "2026-05-03",
    expenses: [],
    checklist: [],
    itinerary: [],
    flights: [],
  },
];

const domesticOnlyTrips: Trip[] = [
  {
    id: "trip-domestic-2025",
    user_id: "user-1",
    name: "Kaohsiung & Domestic Hop",
    destination: "Kaohsiung, Taiwan",
    startDate: "2025-05-01",
    endDate: "2025-05-03",
    expenses: [],
    checklist: [],
    itinerary: [],
    flights: [
      {
        id: "fl-dom-tw",
        user_id: "user-1",
        traveler_name: "Alex",
        price: 3800,
        currency: Currency.TWD,
        cabinClass: "Economy",
        baggage: {
          carryOn: { count: 1, weight: "7" },
          checked: { count: 1, weight: "20" },
        },
        outbound: {
          airline: "Mandarin Airlines",
          flightNumber: "AE331",
          departureAirport: "TPE",
          arrivalAirport: "KHH",
          departureTime: "2025-05-01T08:00",
          arrivalTime: "2025-05-01T09:05",
        },
        inbound: {
          airline: "Mandarin Airlines",
          flightNumber: "AE332",
          departureAirport: "KHH",
          arrivalAirport: "TPE",
          departureTime: "2025-05-03T18:00",
          arrivalTime: "2025-05-03T19:05",
        },
      },
    ],
  },
];

describe("PassportModal Smoke Tests", () => {
  it("renders real-world foreign arrival/departure stamps via document.body portal without home or layover stamps", () => {
    render(
      <LocalizationProvider>
        <PassportModal
          isOpen
          onClose={vi.fn()}
          trips={mixedTrips}
          language="zh"
          now={REFERENCE_NOW}
        />
      </LocalizationProvider>
    );

    const modal = screen.getByTestId("passport-modal");
    expect(modal.parentElement).toBe(document.body);
    expect(modal.className).toContain("z-[9999]");

    // Summary pills reflect 2 stamped entries (GVA arrival, ZRH departure) across 1 foreign country (CH)
    expect(screen.getByTestId("passport-summary-stamped")).toHaveTextContent("2 枚已蓋章");
    expect(screen.getByTestId("passport-summary-countries")).toHaveTextContent("1 國");

    // 2 past stamps (GVA arrival, ZRH departure) + 2 future scheduled stamps (CTS arrival, CTS departure)
    const allStampButtons = modal.querySelectorAll("[data-stamped]");
    const stampedButtons = modal.querySelectorAll('[data-stamped="true"]');
    const scheduledButtons = modal.querySelectorAll('[data-stamped="false"]');
    expect(allStampButtons).toHaveLength(4);
    expect(stampedButtons).toHaveLength(2);
    expect(scheduledButtons).toHaveLength(2);

    // Home airport (TPE) and airside layover (DXB) must never appear
    expect(modal).not.toHaveTextContent("TPE");
    expect(modal).not.toHaveTextContent("DXB");

    // Verify kind labels & scheduled label
    expect(modal).toHaveTextContent("ARRIVAL · 入境");
    expect(modal).toHaveTextContent("DEPARTURE · 出境");
    expect(modal).toHaveTextContent("SCHEDULED · 待蓋章");
    expect(screen.getByTestId("passport-page-indicator")).toHaveTextContent("PAGE 01 / 01");
  });

  it("filters stamps accurately via Stamped and Scheduled tabs", () => {
    render(
      <LocalizationProvider>
        <PassportModal
          isOpen
          onClose={vi.fn()}
          trips={mixedTrips}
          language="zh"
          now={REFERENCE_NOW}
        />
      </LocalizationProvider>
    );

    const modal = screen.getByTestId("passport-modal");

    // Switch to 已蓋章
    fireEvent.click(screen.getByTestId("passport-filter-stamped"));
    expect(modal.querySelectorAll('[data-stamped="true"]')).toHaveLength(2);
    expect(modal.querySelectorAll('[data-stamped="false"]')).toHaveLength(0);
    expect(modal).toHaveTextContent("GVA");
    expect(modal).toHaveTextContent("ZRH");
    expect(modal).not.toHaveTextContent("CTS");

    // Switch to 待起飛
    fireEvent.click(screen.getByTestId("passport-filter-scheduled"));
    expect(modal.querySelectorAll('[data-stamped="true"]')).toHaveLength(0);
    expect(modal.querySelectorAll('[data-stamped="false"]')).toHaveLength(2);
    expect(modal).toHaveTextContent("CTS");
    expect(modal).not.toHaveTextContent("GVA");

    // Back to 全部
    fireEvent.click(screen.getByTestId("passport-filter-all"));
    expect(modal.querySelectorAll("[data-stamped]")).toHaveLength(4);
  });

  it("renders a clean empty state when no international flights exist (flightless or domestic-only trips)", () => {
    const { rerender } = render(
      <LocalizationProvider>
        <PassportModal
          isOpen
          onClose={vi.fn()}
          trips={flightlessTrips}
          language="zh"
          now={REFERENCE_NOW}
        />
      </LocalizationProvider>
    );

    expect(screen.getByTestId("passport-empty-state")).toBeInTheDocument();
    expect(screen.getByTestId("passport-empty-state")).toHaveTextContent(
      "尚未收錄護照印章"
    );
    expect(screen.getByTestId("passport-export-png-btn")).toBeDisabled();

    rerender(
      <LocalizationProvider>
        <PassportModal
          isOpen
          onClose={vi.fn()}
          trips={domesticOnlyTrips}
          language="zh"
          now={REFERENCE_NOW}
        />
      </LocalizationProvider>
    );

    expect(screen.getByTestId("passport-empty-state")).toBeInTheDocument();
    expect(screen.getByTestId("passport-export-png-btn")).toBeDisabled();
  });

  it("invokes onSelectTrip and onClose when clicking a stamp, and closes on Escape", () => {
    const onSelectTrip = vi.fn();
    const onClose = vi.fn();

    render(
      <LocalizationProvider>
        <PassportModal
          isOpen
          onClose={onClose}
          trips={mixedTrips}
          language="zh"
          onSelectTrip={onSelectTrip}
          now={REFERENCE_NOW}
        />
      </LocalizationProvider>
    );

    const modal = screen.getByTestId("passport-modal");
    const firstStamp = modal.querySelector("[data-stamped]") as HTMLElement;
    expect(firstStamp).not.toBeNull();

    fireEvent.click(firstStamp);
    expect(onSelectTrip).toHaveBeenCalledWith("trip-swiss-2025");
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
