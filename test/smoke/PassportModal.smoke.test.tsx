import { beforeEach, describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { PassportModal } from "../../src/features/trips/PassportModal";
import { clearManuallyStampedIds, getManuallyStampedIds } from "../../src/features/trips/services/passportStampService";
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
  beforeEach(() => {
    clearManuallyStampedIds();
  });

  it("renders deduplicated ready and scheduled stamps via document.body portal without home-country stamps", () => {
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

    // Initially 0 stamped, 3 ready (DXB, GVA, ZRH), 1 scheduled (CTS)
    expect(screen.getByTestId("passport-summary-stamped")).toHaveTextContent("0 枚已蓋章");
    expect(screen.getByTestId("passport-summary-ready")).toHaveTextContent("3 枚待蓋章");
    expect(screen.getByTestId("passport-summary-countries")).toHaveTextContent("0 國");

    expect(modal.querySelectorAll('[data-stamp-status="ready"]')).toHaveLength(3);
    expect(modal.querySelectorAll('[data-stamp-status="scheduled"]')).toHaveLength(1);
    expect(modal.querySelectorAll('[data-stamp-status="stamped"]')).toHaveLength(0);

    // Home airport (TPE) must never appear
    expect(modal).not.toHaveTextContent("TPE");

    // Ready stamps show Tap to Stamp CTA; future CTS shows unlock date
    expect(screen.getByTestId("stamp-action-DXB")).toHaveTextContent("點此蓋章");
    expect(screen.getByTestId("stamp-action-GVA")).toHaveTextContent("點此蓋章");
    expect(screen.getByTestId("stamp-action-ZRH")).toHaveTextContent("點此蓋章");
    expect(modal).toHaveTextContent("待起飛 · 2027-04-02 解鎖");
    expect(screen.getByTestId("passport-page-indicator")).toHaveTextContent("PAGE 01 / 01");
  });

  it("stamps a ready card on click, persists to localStorage, plays tactile transition, and navigates on second click", () => {
    const onSelectTrip = vi.fn();
    const onClose = vi.fn();
    const onStampsChange = vi.fn();

    render(
      <LocalizationProvider>
        <PassportModal
          isOpen
          onClose={onClose}
          trips={mixedTrips}
          language="zh"
          onSelectTrip={onSelectTrip}
          onStampsChange={onStampsChange}
          now={REFERENCE_NOW}
        />
      </LocalizationProvider>
    );

    const gvaCard = screen.getByTestId("passport-stamp-trip-swiss-2025-GVA");
    expect(gvaCard).toHaveAttribute("data-stamp-status", "ready");
    expect(gvaCard).toHaveAttribute("data-stamped", "false");

    // First click stamps the ready card and stays inside PassportModal
    fireEvent.click(gvaCard);

    expect(gvaCard).toHaveAttribute("data-stamp-status", "stamped");
    expect(gvaCard).toHaveAttribute("data-stamped", "true");
    expect(gvaCard).toHaveTextContent("ARRIVAL · 入境");
    expect(screen.queryByTestId("stamp-action-GVA")).not.toBeInTheDocument();

    // Persisted in localStorage and notified parent
    expect(getManuallyStampedIds().has("trip-swiss-2025-GVA")).toBe(true);
    expect(onStampsChange).toHaveBeenCalledTimes(1);
    expect(onSelectTrip).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    // Summary pills updated immediately
    expect(screen.getByTestId("passport-summary-stamped")).toHaveTextContent("1 枚已蓋章");
    expect(screen.getByTestId("passport-summary-ready")).toHaveTextContent("2 枚待蓋章");
    expect(screen.getByTestId("passport-summary-countries")).toHaveTextContent("1 國");

    // Second click on the stamped card navigates to the trip and closes modal
    fireEvent.click(gvaCard);
    expect(onSelectTrip).toHaveBeenCalledWith("trip-swiss-2025");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("filters stamps accurately via Ready, Stamped, and Scheduled tabs", () => {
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

    // Stamp DXB first so all 3 states exist simultaneously
    fireEvent.click(screen.getByTestId("passport-stamp-trip-swiss-2025-DXB"));

    const modal = screen.getByTestId("passport-modal");

    // Switch to 待蓋章 (ready)
    fireEvent.click(screen.getByTestId("passport-filter-ready"));
    expect(modal.querySelectorAll('[data-stamp-status="ready"]')).toHaveLength(2);
    expect(modal).toHaveTextContent("GVA");
    expect(modal).toHaveTextContent("ZRH");
    expect(modal).not.toHaveTextContent("DXB");
    expect(modal).not.toHaveTextContent("CTS");

    // Switch to 已蓋章 (stamped)
    fireEvent.click(screen.getByTestId("passport-filter-stamped"));
    expect(modal.querySelectorAll('[data-stamp-status="stamped"]')).toHaveLength(1);
    expect(modal).toHaveTextContent("DXB");
    expect(modal).not.toHaveTextContent("GVA");

    // Switch to 待起飛 (scheduled)
    fireEvent.click(screen.getByTestId("passport-filter-scheduled"));
    expect(modal.querySelectorAll('[data-stamp-status="scheduled"]')).toHaveLength(1);
    expect(modal).toHaveTextContent("CTS");
    expect(modal).not.toHaveTextContent("DXB");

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

  it("navigates on clicking a scheduled stamp and closes on Escape", () => {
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

    const ctsCard = screen.getByTestId("passport-stamp-trip-hokkaido-2027-CTS");
    expect(ctsCard).toHaveAttribute("data-stamp-status", "scheduled");

    fireEvent.click(ctsCard);
    expect(onSelectTrip).toHaveBeenCalledWith("trip-hokkaido-2027");
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
