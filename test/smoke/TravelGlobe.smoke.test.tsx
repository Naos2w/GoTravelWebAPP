import { beforeEach, describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { TravelGlobeCard } from "../../src/features/trips/TravelGlobeCard";
import { TripsListView } from "../../src/pages/TripsListView";
import { clearManuallyStampedIds } from "../../src/features/trips/services/passportStampService";
import { LocalizationProvider } from "../../src/shared/contexts/LocalizationContext";
import { Currency, Trip } from "../../src/types";

const sampleTrips: Trip[] = [
  {
    id: "trip-tokyo-2026",
    user_id: "user-1",
    name: "Tokyo Autumn Escape",
    destination: "Tokyo, Japan",
    startDate: "2026-11-10",
    endDate: "2026-11-15",
    expenses: [],
    checklist: [],
    flights: [
      {
        id: "fl-1",
        user_id: "user-1",
        traveler_name: "Alex",
        price: 15000,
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
          departureTime: "2026-11-10T08:50",
          arrivalTime: "2026-11-10T13:15",
        },
        inbound: {
          airline: "EVA Air",
          flightNumber: "BR197",
          departureAirport: "NRT",
          arrivalAirport: "TPE",
          departureTime: "2026-11-15T14:15",
          arrivalTime: "2026-11-15T17:05",
        },
      },
    ],
    itinerary: [
      {
        date: "2026-11-11",
        items: [
          {
            id: "it-1",
            time: "10:00",
            placeName: "Senso-ji Temple",
            lat: 35.7148,
            lng: 139.7967,
            type: "Place",
            date: "2026-11-11",
          },
        ],
      },
    ],
  },
  {
    id: "trip-seoul-2025",
    user_id: "user-1",
    name: "Seoul Winter Food Run",
    destination: "Seoul, Korea",
    startDate: "2025-02-05",
    endDate: "2025-02-09",
    expenses: [],
    checklist: [],
    flights: [
      {
        id: "fl-2",
        user_id: "user-1",
        traveler_name: "Alex",
        price: 9800,
        currency: Currency.TWD,
        cabinClass: "Economy",
        baggage: {
          carryOn: { count: 1, weight: "7" },
          checked: { count: 1, weight: "20" },
        },
        outbound: {
          airline: "Korean Air",
          flightNumber: "KE186",
          departureAirport: "TPE",
          arrivalAirport: "ICN",
          departureTime: "2025-02-05T12:25",
          arrivalTime: "2025-02-05T15:50",
        },
      },
    ],
    itinerary: [
      {
        date: "2025-02-06",
        items: [
          {
            id: "it-2",
            time: "13:00",
            placeName: "Gyeongbokgung Palace",
            lat: 37.5796,
            lng: 126.977,
            type: "Place",
            date: "2025-02-06",
          },
        ],
      },
    ],
  },
];

describe("TravelGlobeCard & TripsListView Integration Smoke Tests", () => {
  beforeEach(() => {
    clearManuallyStampedIds();
  });

  it("renders passport stats, country flag chips, and airport chips ONLY (no noisy place-name chips)", () => {
    render(
      <LocalizationProvider>
        <TravelGlobeCard trips={sampleTrips} language="zh" />
      </LocalizationProvider>
    );

    expect(screen.getByTestId("travel-globe-card")).toBeInTheDocument();
    expect(screen.getByTestId("travel-globe-canvas")).toBeInTheDocument();

    const tripsTile = screen.getByTestId("globe-stat-trips");
    const flightsTile = screen.getByTestId("globe-stat-flights");
    const distanceTile = screen.getByTestId("globe-stat-distance");
    const countriesTile = screen.getByTestId("globe-stat-countries");

    expect(tripsTile).toHaveTextContent("2");
    expect(flightsTile).toHaveTextContent("3");
    expect(distanceTile).toHaveTextContent("km");
    expect(countriesTile).toHaveTextContent("3 國 · 3 機場");

    // Verify tabular-nums numeric discipline on stat values
    expect(tripsTile.querySelector(".tabular-nums")).not.toBeNull();
    expect(distanceTile.querySelector(".tabular-nums")).not.toBeNull();
    expect(countriesTile.querySelector(".tabular-nums")).not.toBeNull();

    // Verify Country Flag chips (inline SVG) are rendered
    const twChip = screen.getByTestId("globe-country-chip-TW");
    const jpChip = screen.getByTestId("globe-country-chip-JP");
    const krChip = screen.getByTestId("globe-country-chip-KR");
    expect(twChip).toHaveTextContent("台灣");
    expect(jpChip).toHaveTextContent("日本");
    expect(krChip).toHaveTextContent("韓國");
    expect(jpChip.querySelector("svg")).not.toBeNull();

    // Verify Airport IATA chips are rendered
    expect(screen.getByTestId("globe-pin-chip-airport-TPE")).toBeInTheDocument();
    expect(screen.getByTestId("globe-pin-chip-airport-NRT")).toBeInTheDocument();
    expect(screen.getByTestId("globe-pin-chip-airport-ICN")).toBeInTheDocument();

    // Verify noisy itinerary place-name chips are completely absent
    expect(screen.queryByText("Senso-ji Temple")).not.toBeInTheDocument();
    expect(screen.queryByText("Gyeongbokgung Palace")).not.toBeInTheDocument();
  });

  it("highlights matching trips when clicking a country flag chip and opens PassportModal via button", () => {
    const onHighlightTripIds = vi.fn();
    const onSelectTrip = vi.fn();

    render(
      <LocalizationProvider>
        <TravelGlobeCard
          trips={sampleTrips}
          language="zh"
          onHighlightTripIds={onHighlightTripIds}
          onSelectTrip={onSelectTrip}
        />
      </LocalizationProvider>
    );

    const jpChip = screen.getByTestId("globe-country-chip-JP");
    fireEvent.click(jpChip);
    expect(onHighlightTripIds).toHaveBeenCalledWith(
      ["trip-tokyo-2026"],
      "日本"
    );

    // Toggling the same country chip clears highlight
    fireEvent.click(jpChip);
    expect(onHighlightTripIds).toHaveBeenLastCalledWith(null);

    // Ready badge displays 2 unlocked stamps waiting to be stamped
    expect(screen.getByTestId("globe-passport-ready-badge")).toHaveTextContent("2");

    // Clicking the Passport button opens PassportModal in document.body
    expect(screen.queryByTestId("passport-modal")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("globe-passport-btn"));

    const modal = screen.getByTestId("passport-modal");
    expect(modal).toBeInTheDocument();
    expect(modal.parentElement).toBe(document.body);

    // First click stamps a ready card (ready badge updates to 1), second click navigates to its trip and closes modal
    const firstStamp = modal.querySelector("[data-stamped]") as HTMLElement;
    expect(firstStamp).not.toBeNull();
    fireEvent.click(firstStamp);
    expect(firstStamp).toHaveAttribute("data-stamped", "true");
    expect(screen.getByTestId("globe-passport-ready-badge")).toHaveTextContent("1");
    expect(onSelectTrip).not.toHaveBeenCalled();

    fireEvent.click(firstStamp);
    expect(onSelectTrip).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("passport-modal")).not.toBeInTheDocument();
  });

  it("updates displayed stats and chips when clicking a year filter pill", () => {
    render(
      <LocalizationProvider>
        <TravelGlobeCard trips={sampleTrips} language="zh" />
      </LocalizationProvider>
    );

    expect(screen.getByTestId("globe-stat-trips")).toHaveTextContent("2");
    expect(screen.getByTestId("globe-stat-flights")).toHaveTextContent("3");

    fireEvent.click(screen.getByTestId("globe-year-2025"));

    expect(screen.getByTestId("globe-stat-trips")).toHaveTextContent("1");
    expect(screen.getByTestId("globe-stat-flights")).toHaveTextContent("1");
    expect(screen.getByTestId("globe-stat-countries")).toHaveTextContent(
      "2 國 · 2 機場"
    );
    expect(screen.getByTestId("globe-country-chip-KR")).toBeInTheDocument();
    expect(
      screen.queryByTestId("globe-country-chip-JP")
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("globe-pin-chip-airport-ICN")).toBeInTheDocument();
    expect(
      screen.queryByTestId("globe-pin-chip-airport-NRT")
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("globe-year-all"));
    expect(screen.getByTestId("globe-stat-trips")).toHaveTextContent("2");
  });

  it("triggers onHighlightTripIds on airport chip click and hides canvas body on collapse", () => {
    const onHighlightTripIds = vi.fn();

    render(
      <LocalizationProvider>
        <TravelGlobeCard
          trips={sampleTrips}
          language="zh"
          onHighlightTripIds={onHighlightTripIds}
        />
      </LocalizationProvider>
    );

    const nrtChip = screen.getByTestId("globe-pin-chip-airport-NRT");
    fireEvent.click(nrtChip);
    expect(onHighlightTripIds).toHaveBeenCalledWith(
      ["trip-tokyo-2026"],
      "NRT"
    );

    // Clicking the same chip again clears the highlight
    fireEvent.click(nrtChip);
    expect(onHighlightTripIds).toHaveBeenLastCalledWith(null);

    // Collapse hides canvas body cleanly
    expect(screen.getByTestId("travel-globe-body")).toBeInTheDocument();
    const collapseBtn = screen.getByTestId("globe-collapse-btn");
    fireEvent.click(collapseBtn);
    expect(screen.queryByTestId("travel-globe-body")).not.toBeInTheDocument();
    expect(screen.queryByTestId("travel-globe-canvas")).not.toBeInTheDocument();

    // Expand restores canvas body
    fireEvent.click(collapseBtn);
    expect(screen.getByTestId("travel-globe-body")).toBeInTheDocument();
  });

  it("renders the globe section in TripsListView and filters trip cards when highlighted", async () => {
    render(
      <LocalizationProvider>
        <TripsListView
          trips={sampleTrips}
          currentUserId="user-1"
          syncStatus="synced"
          error={null}
          showCreateForm={false}
          headerProfile={<div>Profile</div>}
          onManualResync={vi.fn()}
          onOpenCreateForm={vi.fn()}
          onCloseCreateForm={vi.fn()}
          onCreateTripSubmit={vi.fn().mockResolvedValue(undefined)}
          onSelectTrip={vi.fn()}
          onDeleteTripClick={vi.fn()}
          calculateTripTotal={() => 15000}
          getGradient={() => "from-slate-700 to-slate-900"}
        />
      </LocalizationProvider>
    );

    expect(screen.getByTestId("travel-globe-section")).toBeInTheDocument();

    // Wait for React.lazy TravelGlobeCard to resolve
    const jpChip = await screen.findByTestId("globe-country-chip-JP");

    // Both trip cards are visible initially
    expect(screen.getByText("Tokyo Autumn Escape")).toBeInTheDocument();
    expect(screen.getByText("Seoul Winter Food Run")).toBeInTheDocument();

    // Highlighting Japan filters trips down to Tokyo only and shows dismissible filter pill
    fireEvent.click(jpChip);

    await waitFor(() => {
      expect(screen.getByTestId("globe-highlight-pill")).toHaveTextContent(
        "日本"
      );
    });
    expect(screen.getByText("Tokyo Autumn Escape")).toBeInTheDocument();
    expect(screen.queryByText("Seoul Winter Food Run")).not.toBeInTheDocument();

    // Dismissing the filter pill restores all trip cards
    fireEvent.click(screen.getByTestId("globe-highlight-clear-btn"));
    expect(screen.queryByTestId("globe-highlight-pill")).not.toBeInTheDocument();
    expect(screen.getByText("Tokyo Autumn Escape")).toBeInTheDocument();
    expect(screen.getByText("Seoul Winter Food Run")).toBeInTheDocument();
  });
});
