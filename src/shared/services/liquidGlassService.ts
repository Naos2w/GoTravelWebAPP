/**
 * Liquid Glass helpers: capability detection and SDF displacement-map generation
 * for Chromium SVG backdrop refraction (Tier 2). Pure and jsdom-safe.
 */

const matches = (query: string): boolean => {
  try {
    return (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia(query).matches
    );
  } catch {
    return false;
  }
};

/** True only for real Chromium engines (not iOS WebKit shells / Firefox / Safari). */
const isChromiumEngine = (): boolean => {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/(Firefox|FxiOS|CriOS|EdgiOS|OPiOS|iPhone|iPad|iPod)/i.test(ua)) {
    return false;
  }
  const brands = (
    navigator as Navigator & {
      userAgentData?: { brands?: { brand: string }[] };
    }
  ).userAgentData?.brands;
  if (brands?.some((b) => /chromium/i.test(b.brand))) return true;
  return /(Chrome|Chromium|Edg)\//.test(ua);
};

export const canUseChromiumSvgBackdropRefraction = (): boolean => {
  if (!isChromiumEngine()) return false;
  if (matches("(prefers-reduced-transparency: reduce)")) return false;
  if (matches("(prefers-contrast: more)")) return false;
  return true;
};

/**
 * Rounded-rect SDF displacement map as a PNG data URL.
 * Center is neutral (R=G=128); inside the `bezelPx` rim, pixels are pushed along
 * the inward normal with quadratic falloff toward the edge.
 * With `pinchInward` the rim vectors are flipped (R = 128 + sign * nx * mag * 127,
 * nx = outward normal): the lens samples from outside the rim so the content
 * is pinched inward, like a convex water droplet.
 * Returns null when canvas/2d context is unavailable.
 */
export const generateRoundedRectSdfDataUrl = (
  width: number,
  height: number,
  radius: number,
  bezelPx = 14,
  pinchInward = false
): string | null => {
  if (typeof document === "undefined") return null;
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  let ctx: CanvasRenderingContext2D | null = null;
  let canvas: HTMLCanvasElement;
  try {
    canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    ctx = canvas.getContext("2d");
  } catch {
    return null;
  }
  if (!ctx) return null;

  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const bezel = Math.max(1, bezelPx);
  const hx = w / 2;
  const hy = h / 2;
  const image = ctx.createImageData(w, h);
  const data = image.data;
  const sign = pinchInward ? 1 : -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - hx;
      const py = y + 0.5 - hy;
      const qx = Math.abs(px) - (hx - r);
      const qy = Math.abs(py) - (hy - r);
      const ox = Math.max(qx, 0);
      const oy = Math.max(qy, 0);
      const outerLen = Math.hypot(ox, oy);
      const sd = outerLen + Math.min(Math.max(qx, qy), 0) - r; // <0 inside

      let dx = 0;
      let dy = 0;
      if (sd < 0 && -sd < bezel) {
        // Outward gradient, then flip to point inward.
        let gx: number;
        let gy: number;
        if (outerLen > 0) {
          gx = ox / outerLen;
          gy = oy / outerLen;
        } else if (qx > qy) {
          gx = 1;
          gy = 0;
        } else {
          gx = 0;
          gy = 1;
        }
        gx *= Math.sign(px) || 1;
        gy *= Math.sign(py) || 1;
        const t = 1 - -sd / bezel; // 0 at bezel inner edge -> 1 at rim
        const mag = t * t;
        dx = sign * gx * mag;
        dy = sign * gy * mag;
      }

      const i = (y * w + x) * 4;
      data[i] = Math.round(128 + dx * 127);
      data[i + 1] = Math.round(128 + dy * 127);
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }

  try {
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL("image/png") || null;
  } catch {
    return null;
  }
};

/** Pill-shaped water-droplet displacement map (inward-pinching by default). */
export const generateDropletSdfDataUrl = (
  width = 86,
  height = 66,
  radius = 33,
  bezelPx = 24,
  pinchInward = true
): string | null =>
  generateRoundedRectSdfDataUrl(width, height, radius, bezelPx, pinchInward);
