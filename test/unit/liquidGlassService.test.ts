import { afterEach, describe, expect, it, vi } from "vitest";
import {
  canUseChromiumSvgBackdropRefraction,
  generateDropletSdfDataUrl,
  generateRoundedRectSdfDataUrl,
} from "../../src/shared/services/liquidGlassService";

const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const SAFARI_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const IOS_CHROME_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.0.0 Mobile/15E148 Safari/604.1";
const FIREFOX_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0";

const setNavigator = (
  userAgent: string,
  brands?: { brand: string; version: string }[]
) => {
  vi.stubGlobal("navigator", { userAgent, userAgentData: brands && { brands } });
};

const setMedia = (matching: string[]) => {
  vi.stubGlobal(
    "matchMedia",
    (query: string) => ({ matches: matching.includes(query) }) as MediaQueryList
  );
};

describe("canUseChromiumSvgBackdropRefraction", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("is true for Chromium via userAgentData brands", () => {
    setNavigator("Mozilla/5.0 custom", [{ brand: "Chromium", version: "126" }]);
    setMedia([]);
    expect(canUseChromiumSvgBackdropRefraction()).toBe(true);
  });

  it("is true for Chrome UA without userAgentData", () => {
    setNavigator(CHROME_UA);
    setMedia([]);
    expect(canUseChromiumSvgBackdropRefraction()).toBe(true);
  });

  it("is false for Safari, iOS Chrome (WebKit) and Firefox", () => {
    setMedia([]);
    for (const ua of [SAFARI_UA, IOS_CHROME_UA, FIREFOX_UA]) {
      setNavigator(ua);
      expect(canUseChromiumSvgBackdropRefraction()).toBe(false);
    }
  });

  it("is false when reduced transparency or more contrast is requested", () => {
    setNavigator(CHROME_UA);
    setMedia(["(prefers-reduced-transparency: reduce)"]);
    expect(canUseChromiumSvgBackdropRefraction()).toBe(false);
    setMedia(["(prefers-contrast: more)"]);
    expect(canUseChromiumSvgBackdropRefraction()).toBe(false);
  });
});

describe("generateRoundedRectSdfDataUrl", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns null when the 2d context is unavailable", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    expect(generateRoundedRectSdfDataUrl(100, 56, 28)).toBeNull();
  });

  it("paints a neutral center and displaced rim", () => {
    const w = 100;
    const h = 56;
    let captured: ImageData | null = null;
    const ctx = {
      createImageData: (cw: number, ch: number) =>
        ({
          width: cw,
          height: ch,
          data: new Uint8ClampedArray(cw * ch * 4),
        }) as ImageData,
      putImageData: (img: ImageData) => {
        captured = img;
      },
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      ctx as unknown as CanvasRenderingContext2D
    );
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/png;base64,AAAA"
    );

    expect(generateRoundedRectSdfDataUrl(w, h, 28, 14)).toBe(
      "data:image/png;base64,AAAA"
    );
    const data = (captured as unknown as ImageData).data;
    const at = (x: number, y: number) => (y * w + x) * 4;

    const c = at(w / 2, h / 2);
    expect([data[c], data[c + 1], data[c + 3]]).toEqual([128, 128, 255]);

    // Left rim, vertically centered: pushed inward (+x) => R > 128, G neutral
    const l = at(1, h / 2);
    expect(data[l]).toBeGreaterThan(128);
    expect(Math.abs(data[l + 1] - 128)).toBeLessThanOrEqual(4);
    // Top rim: pushed inward (+y) => G > 128
    const t = at(w / 2, 1);
    expect(data[t + 1]).toBeGreaterThan(128);
  });
});

describe("generateDropletSdfDataUrl", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const capture = () => {
    let captured: ImageData | null = null;
    const ctx = {
      createImageData: (cw: number, ch: number) =>
        ({
          width: cw,
          height: ch,
          data: new Uint8ClampedArray(cw * ch * 4),
        }) as ImageData,
      putImageData: (img: ImageData) => {
        captured = img;
      },
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      ctx as unknown as CanvasRenderingContext2D
    );
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/png;base64,AAAA"
    );
    return () => (captured as unknown as ImageData).data;
  };

  it("returns null safely when the 2d context is unavailable (jsdom)", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    expect(generateDropletSdfDataUrl()).toBeNull();
  });

  it("pinches inward by default: left rim R < 128, top rim G < 128, neutral center", () => {
    const data = capture();
    expect(generateDropletSdfDataUrl(86, 66, 33, 24, true)).toBe(
      "data:image/png;base64,AAAA"
    );
    const d = data();
    const at = (x: number, y: number) => (y * 86 + x) * 4;
    const l = at(1, 33);
    expect(d[l]).toBeLessThan(128);
    const t = at(43, 1);
    expect(d[t + 1]).toBeLessThan(128);
    const c = at(43, 33);
    expect([d[c], d[c + 1]]).toEqual([128, 128]);
  });

  it("pinchInward = false flips the rim vectors (R > 128 on the left rim)", () => {
    const data = capture();
    generateDropletSdfDataUrl(86, 66, 33, 24, false);
    const d = data();
    expect(d[(33 * 86 + 1) * 4]).toBeGreaterThan(128);
    expect(d[(1 * 86 + 43) * 4 + 1]).toBeGreaterThan(128);
  });
});
