import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ShareTargetModal } from "../../src/shared/components/ShareTargetModal";
import { PrintExportStudio } from "../../src/features/export/PrintExportStudio";
import { GuidePage } from "../../src/pages/GuidePage";
import { MapView } from "../../src/features/itinerary/MapView";
import { LocalizationProvider } from "../../src/shared/contexts/LocalizationContext";
import { ItineraryItem, Trip } from "../../src/types";
import * as mapUrlService from "../../src/features/itinerary/services/mapUrlService";
import * as searchPlaceService from "../../src/features/itinerary/services/searchPlaceService";

const mockMapInstance = {
  setView: vi.fn(),
  panTo: vi.fn(),
  flyTo: vi.fn(),
  fitBounds: vi.fn(),
  stop: vi.fn(),
  getCenter: vi.fn().mockReturnValue({ lat: 35.68, lng: 139.76 }),
  getBounds: vi.fn().mockReturnValue({
    getNorthEast: () => ({ lat: 35.75, lng: 139.85 }),
    getSouthWest: () => ({ lat: 35.60, lng: 139.65 }),
  }),
  getZoom: vi.fn().mockReturnValue(14),
  getSize: vi.fn().mockReturnValue({ x: 400, y: 600 }),
  getContainer: vi.fn().mockReturnValue(document.createElement("div")),
  invalidateSize: vi.fn(),
};

vi.mock("react-leaflet", () => ({
  MapContainer: ({ children }: any) => (
    <div data-testid="map-container">{children}</div>
  ),
  TileLayer: () => <div data-testid="tile-layer" />,
  Marker: ({ children }: any) => <div data-testid="marker">{children}</div>,
  Popup: ({ children }: any) => <div data-testid="popup">{children}</div>,
  Polyline: () => <div data-testid="polyline" />,
  useMap: () => mockMapInstance,
}));

vi.mock("leaflet", () => ({
  default: {
    divIcon: (opts: any) => opts ?? {},
    latLngBounds: () => ({
      extend: vi.fn(),
      isValid: vi.fn().mockReturnValue(true),
      toBBoxString: vi.fn().mockReturnValue("0,0,1,1"),
    }),
  },
  divIcon: (opts: any) => opts ?? {},
  latLngBounds: () => ({
    extend: vi.fn(),
    isValid: vi.fn().mockReturnValue(true),
    toBBoxString: vi.fn().mockReturnValue("0,0,1,1"),
  }),
}));

const mockTrips: Trip[] = [
  {
    id: "trip-tokyo",
    user_id: "user-1",
    name: "Tokyo Spring",
    destination: "Tokyo, Japan",
    startDate: "2026-04-01",
    endDate: "2026-04-03",
    flights: [],
    expenses: [],
    checklist: [],
    itinerary: [
      {
        date: "2026-04-01",
        items: [
          {
            id: "stop-1",
            trip_id: "trip-tokyo",
            user_id: "user-1",
            time: "09:00",
            placeName: "Senso-ji",
            lat: 35.7148,
            lng: 139.7967,
            type: "Place",
            date: "2026-04-01",
          },
        ],
      },
      { date: "2026-04-02", items: [] },
    ],
  },
];

describe("Phase 18 ShareTarget short-URL expansion & iPhone Share Sheet Shortcut UX", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("auto-expands maps.app.goo.gl short URL in ShareTargetModal, fills name & coords, and submits expandedUrl", async () => {
    const shortUrl = "https://maps.app.goo.gl/XyZ12345";
    const expandedUrl =
      "https://www.google.com/maps/place/Ichiran+Shibuya/@35.6612,139.7010,17z/data=!3m1!4b1!8m2!3d35.66123!4d139.70105";

    let resolvePromise!: (
      value: (mapUrlService.ParsedPlaceInfo & { expandedUrl?: string }) | null
    ) => void;
    const pendingPromise = new Promise<
      (mapUrlService.ParsedPlaceInfo & { expandedUrl?: string }) | null
    >((resolve) => {
      resolvePromise = resolve;
    });

    const resolveSpy = vi
      .spyOn(mapUrlService, "resolveLocationInputAsync")
      .mockReturnValue(pendingPromise);

    const onSave = vi.fn();

    render(
      <LocalizationProvider>
        <ShareTargetModal
          isOpen={true}
          initialTitle=""
          initialText=""
          initialUrl={shortUrl}
          trips={mockTrips}
          defaultTripId="trip-tokyo"
          currentUserId="user-1"
          onSave={onSave}
          onClose={vi.fn()}
        />
      </LocalizationProvider>
    );

    // Loading pill appears while short URL is expanding
    expect(resolveSpy).toHaveBeenCalledWith(shortUrl);
    expect(screen.getByTestId("share-expanding-pill")).toHaveTextContent(
      "正在展開短網址座標..."
    );

    // Resolve short URL expansion
    resolvePromise({
      placeName: "Ichiran Shibuya",
      lat: 35.66123,
      lng: 139.70105,
      source: "data_pin",
      expandedUrl,
    });

    await waitFor(() => {
      expect(
        screen.queryByTestId("share-expanding-pill")
      ).not.toBeInTheDocument();
    });

    // Place name auto-populated & coordinates badge shown
    const nameInput = screen.getByTestId(
      "share-place-name-input"
    ) as HTMLInputElement;
    expect(nameInput.value).toBe("Ichiran Shibuya");
    expect(screen.getByTestId("share-url-preview")).toHaveTextContent(
      expandedUrl
    );
    expect(screen.getByTestId("share-resolved-coords")).toHaveTextContent(
      "35.6612, 139.7011"
    );

    // Submit form -> saves exact lat/lng, placeName, and expanded googleMapsUrl
    fireEvent.click(screen.getByTestId("share-target-save-btn"));

    expect(onSave).toHaveBeenCalledTimes(1);
    const [updatedTrip, savedItem] = onSave.mock.calls[0];
    expect(updatedTrip.id).toBe("trip-tokyo");
    expect(savedItem.placeName).toBe("Ichiran Shibuya");
    expect(savedItem.lat).toBeCloseTo(35.66123, 5);
    expect(savedItem.lng).toBeCloseTo(139.70105, 5);
    expect(savedItem.googleMapsUrl).toBe(expandedUrl);
  });

  it("preserves explicit non-generic initialTitle while still applying expanded lat/lng in ShareTargetModal", async () => {
    const shortUrl = "https://maps.app.goo.gl/CustomTitle99";
    const expandedUrl =
      "https://www.google.com/maps/place/Tsukiji+Outer+Market/@35.6654,139.7707,17z";

    vi.spyOn(mapUrlService, "resolveLocationInputAsync").mockResolvedValue({
      placeName: "Tsukiji Outer Market",
      lat: 35.6654,
      lng: 139.7707,
      source: "camera",
      expandedUrl,
    });

    const onSave = vi.fn();

    render(
      <LocalizationProvider>
        <ShareTargetModal
          isOpen={true}
          initialTitle="築地場外市場 - Google Maps"
          initialUrl={shortUrl}
          trips={mockTrips}
          defaultTripId="trip-tokyo"
          currentUserId="user-1"
          onSave={onSave}
          onClose={vi.fn()}
        />
      </LocalizationProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("share-resolved-coords")).toBeInTheDocument();
    });

    const nameInput = screen.getByTestId(
      "share-place-name-input"
    ) as HTMLInputElement;
    expect(nameInput.value).toBe("築地場外市場");

    fireEvent.click(screen.getByTestId("share-target-save-btn"));
    expect(onSave).toHaveBeenCalledTimes(1);
    const [, savedItem] = onSave.mock.calls[0];
    expect(savedItem.placeName).toBe("築地場外市場");
    expect(savedItem.lat).toBeCloseTo(35.6654, 4);
    expect(savedItem.lng).toBeCloseTo(139.7707, 4);
    expect(savedItem.googleMapsUrl).toBe(expandedUrl);
  });

  it("preserves shared place name prefix passed via ?url= from iPhone Share Sheet Shortcut", async () => {
    const shortUrl = "https://maps.app.goo.gl/IosShortcut77";
    const iosPayload = `明治神宮\n${shortUrl}`;
    const expandedUrl =
      "https://www.google.com/maps/place/Meiji+Jingu/@35.6764,139.6993,17z";

    const resolveSpy = vi
      .spyOn(mapUrlService, "resolveLocationInputAsync")
      .mockResolvedValue({
        placeName: "Meiji Jingu",
        lat: 35.6764,
        lng: 139.6993,
        source: "camera",
        expandedUrl,
      });

    const onSave = vi.fn();

    render(
      <LocalizationProvider>
        <ShareTargetModal
          isOpen={true}
          initialTitle=""
          initialText=""
          initialUrl={iosPayload}
          trips={mockTrips}
          defaultTripId="trip-tokyo"
          currentUserId="user-1"
          onSave={onSave}
          onClose={vi.fn()}
        />
      </LocalizationProvider>
    );

    expect(resolveSpy).toHaveBeenCalledWith(shortUrl);
    await waitFor(() => {
      expect(screen.getByTestId("share-resolved-coords")).toBeInTheDocument();
    });

    const nameInput = screen.getByTestId(
      "share-place-name-input"
    ) as HTMLInputElement;
    expect(nameInput.value).toBe("明治神宮");

    fireEvent.click(screen.getByTestId("share-target-save-btn"));
    expect(onSave).toHaveBeenCalledTimes(1);
    const [, savedItem] = onSave.mock.calls[0];
    expect(savedItem.placeName).toBe("明治神宮");
    expect(savedItem.lat).toBeCloseTo(35.6764, 4);
    expect(savedItem.lng).toBeCloseTo(139.6993, 4);
    expect(savedItem.googleMapsUrl).toBe(expandedUrl);
  });

  it("toggles iPhone Share Sheet Shortcut 3-step guide in PrintExportStudio Tab 3 and copies prefix URL", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const onNotify = vi.fn();

    render(
      <LocalizationProvider>
        <PrintExportStudio
          trip={mockTrips[0]}
          isOpen={true}
          onClose={vi.fn()}
          onNotify={onNotify}
          initialTab="sync"
        />
      </LocalizationProvider>
    );

    // Default card state is compact — guide panel collapsed
    const toggleBtn = screen.getByTestId("toggle-share-sheet-guide");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveTextContent("設定分享表單捷徑");
    expect(
      screen.queryByTestId("share-sheet-guide-panel")
    ).not.toBeInTheDocument();

    // Expand 3-step Share Sheet guide
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    const panel = screen.getByTestId("share-sheet-guide-panel");
    expect(panel).toBeInTheDocument();
    expect(panel).toHaveTextContent("收錄到 Go Travel");
    expect(panel).toHaveTextContent("在分享表單中顯示");
    expect(panel).toHaveTextContent("URL 編碼");
    expect(panel).toHaveTextContent("打開 URL");
    expect(screen.getByTestId("share-sheet-prefix-url")).toHaveTextContent(
      "/share-target?url="
    );

    // 1-click copy prefix button
    fireEvent.click(screen.getByTestId("copy-share-sheet-prefix"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining("/share-target?url=")
      );
      expect(onNotify).toHaveBeenCalledWith(expect.any(String), "success");
    });

    // Collapse back
    fireEvent.click(toggleBtn);
    expect(
      screen.queryByTestId("share-sheet-guide-panel")
    ).not.toBeInTheDocument();
  });

  it("renders iPhone Share Sheet Shortcut 3-step guide in GuidePage and copies prefix URL", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(
      <GuidePage
        language="zh"
        onBack={vi.fn()}
        onNavigate={vi.fn()}
        onReplayTour={vi.fn()}
      />
    );

    const card = screen.getByTestId("guide-ios-share-sheet-shortcut");
    expect(card).toHaveTextContent("收錄到 Go Travel");
    expect(card).toHaveTextContent("在分享表單中顯示");
    expect(card).toHaveTextContent("URL 編碼");
    expect(card).toHaveTextContent("打開 URL");

    fireEvent.click(screen.getByTestId("guide-copy-share-sheet-prefix"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining("/share-target?url=")
      );
    });
  });

  it("passes destination and anchorPoints from MapView to searchFreePlaces and shows short-URL expanding indicator", async () => {
    const shortUrl = "https://maps.app.goo.gl/MapViewTest1";

    let resolveSearch!: (val: searchPlaceService.PlaceSearchResult[]) => void;
    const searchPromise = new Promise<searchPlaceService.PlaceSearchResult[]>(
      (resolve) => {
        resolveSearch = resolve;
      }
    );

    const searchSpy = vi
      .spyOn(searchPlaceService, "searchFreePlaces")
      .mockReturnValue(searchPromise);

    const dayItems: ItineraryItem[] = mockTrips[0].itinerary[0].items;

    render(
      <LocalizationProvider>
        <MapView items={dayItems} destination="Tokyo, Japan" />
      </LocalizationProvider>
    );

    const input = screen.getByPlaceholderText(/搜尋地點/);
    fireEvent.change(input, { target: { value: shortUrl } });
    fireEvent.submit(input.closest("form")!);

    expect(screen.getByTestId("map-expanding-short-url")).toHaveTextContent(
      "正在展開短網址..."
    );
    expect(searchSpy).toHaveBeenCalledWith(
      shortUrl,
      expect.objectContaining({
        destination: "Tokyo, Japan",
        anchorPoints: [{ lat: 35.7148, lng: 139.7967 }],
      })
    );

    resolveSearch([
      {
        title: "Tokyo Skytree",
        subtitle: "來自 Google Maps 連結",
        lat: 35.7101,
        lng: 139.8107,
        lon: 139.8107,
        source: "google_url",
      },
    ]);

    await waitFor(() => {
      expect(
        screen.queryByTestId("map-expanding-short-url")
      ).not.toBeInTheDocument();
      expect(screen.getByText("Tokyo Skytree")).toBeInTheDocument();
    });
  });
});
