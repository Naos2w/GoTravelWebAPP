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
          flightNumber: "EK367",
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
      },
    ],
  },
  {
    id: "trip-tokyo-2027",
    user_id: "user-1",
    name: "Tokyo Spring Blossoms",
    destination: "Tokyo, Japan",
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
        price: 16500,
        currency: Currency.TWD,
        cabinClass: "Economy",
        baggage: {
          carryOn: { count: 1, weight: "7" },
          checked: { count: 1, weight: "23" },
        },
        outbound: {
          airline: "EVA Air",
          flightNumber: "BR198",
          departureAirport: "TPE",
          arrivalAirport: "NRT",
          departureTime: "2027-04-02T08:50",
          arrivalTime: "2027-04-02T13:15",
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

describe("PassportModal Smoke Tests", () => {
  it("renders stamped and scheduled stamps via document.body portal with z-[9999]", () => {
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

    // Summary pills reflect 3 stamped entries across 3 countries (TW, AE, CH)
    expect(screen.getByTestId("passport-summary-stamped")).toHaveTextContent("3 枚已蓋章");
    expect(screen.getByTestId("passport-summary-countries")).toHaveTextContent("3 國");

    // 3 past stamps (TPE departure, DXB transit, GVA arrival) + 2 future scheduled stamps (TPE, NRT)
    const allStampButtons = modal.querySelectorAll("[data-stamped]");
    const stampedButtons = modal.querySelectorAll('[data-stamped="true"]');
    const scheduledButtons = modal.querySelectorAll('[data-stamped="false"]');
    expect(allStampButtons).toHaveLength(5);
    expect(stampedButtons).toHaveLength(3);
    expect(scheduledButtons).toHaveLength(2);

    // Verify kind labels & scheduled label
    expect(modal).toHaveTextContent("DEPARTURE · 出境");
    expect(modal).toHaveTextContent("TRANSIT · 過境");
    expect(modal).toHaveTextContent("ARRIVAL · 入境");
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
    expect(modal.querySelectorAll('[data-stamped="true"]')).toHaveLength(3);
    expect(modal.querySelectorAll('[data-stamped="false"]')).toHaveLength(0);
    expect(modal).toHaveTextContent("GVA");
    expect(modal).not.toHaveTextContent("NRT");

    // Switch to 待起飛
    fireEvent.click(screen.getByTestId("passport-filter-scheduled"));
    expect(modal.querySelectorAll('[data-stamped="true"]')).toHaveLength(0);
    expect(modal.querySelectorAll('[data-stamped="false"]')).toHaveLength(2);
    expect(modal).toHaveTextContent("NRT");
    expect(modal).not.toHaveTextContent("GVA");

    // Back to 全部
    fireEvent.click(screen.getByTestId("passport-filter-all"));
    expect(modal.querySelectorAll("[data-stamped]")).toHaveLength(5);
  });

  it("renders a clean empty state when no flights exist across trips", () => {
    render(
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
