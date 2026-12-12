interface ServerlessRequest {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end?: () => void;
}

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const CACHE_CONTROL_HEADER = "public, s-maxage=86400, stale-while-revalidate=604800";
const REQUEST_TIMEOUT_MS = 5000;
const MAX_REDIRECT_HOPS = 5;

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc00:/i,
  /^\[?fd/i,
];

const isPrivateOrIpHost = (hostname: string): boolean => {
  if (!hostname) return true;
  if (PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(hostname))) return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) return true;
  if (hostname.includes(":")) return true;
  return false;
};

/**
 * Strict SSRF allowlist for Google short map URLs.
 * Allows ONLY http/https URLs without credentials or custom ports on:
 * - maps.app.goo.gl
 * - goo.gl/maps...
 * - g.co/kgs... or g.co/maps...
 */
export const isAllowedShortMapUrl = (rawUrl: string): boolean => {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port) return false;

  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrIpHost(host)) return false;

  const path = parsed.pathname;

  if (host === "maps.app.goo.gl") {
    return true;
  }
  if (host === "goo.gl") {
    return path === "/maps" || path.startsWith("/maps/");
  }
  if (host === "g.co") {
    return (
      path === "/kgs" ||
      path.startsWith("/kgs/") ||
      path === "/maps" ||
      path.startsWith("/maps/")
    );
  }

  return false;
};

const isStillShortMapHost = (rawUrl: string): boolean => {
  if (!rawUrl) return true;
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return host === "maps.app.goo.gl" || host === "goo.gl" || host === "g.co";
  } catch {
    return true;
  }
};

export const isValidExpandedGoogleUrl = (rawUrl: string): boolean => {
  if (!rawUrl) return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port) return false;

  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrIpHost(host)) return false;

  if (host === "goo.gl") {
    return parsed.pathname === "/maps" || parsed.pathname.startsWith("/maps/");
  }

  // Matches google.<tld>, maps.google.<tld>, www.google.<tld> with real Google TLDs only
  return /^(?:[a-z0-9-]+\.)*google\.(?:com|cat|[a-z]{2}|(?:co|com)\.[a-z]{2})$/.test(host);
};

const isAllowedRedirectHopUrl = (rawUrl: string): boolean =>
  isAllowedShortMapUrl(rawUrl) || isValidExpandedGoogleUrl(rawUrl);

const extractRequestedUrl = (req: ServerlessRequest): string | null => {
  const method = (req.method || "GET").toUpperCase();

  if (method === "GET") {
    const queryUrl = req.query?.url;
    if (typeof queryUrl === "string") return queryUrl;
    if (Array.isArray(queryUrl) && typeof queryUrl[0] === "string") return queryUrl[0];

    if (req.url) {
      try {
        const parsed = new URL(req.url, "http://localhost");
        return parsed.searchParams.get("url");
      } catch {
        return null;
      }
    }
    return null;
  }

  if (method === "POST") {
    let body = req.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        return null;
      }
    }
    if (body && typeof body === "object" && "url" in body) {
      const val = (body as { url?: unknown }).url;
      return typeof val === "string" ? val : null;
    }
    return null;
  }

  return null;
};

const createTimeoutSignal = (
  ms: number
): { signal: AbortSignal | undefined; cleanup: () => void } => {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return { signal: AbortSignal.timeout(ms), cleanup: () => {} };
  }
  if (typeof AbortController !== "undefined") {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    return {
      signal: controller.signal,
      cleanup: () => clearTimeout(timer),
    };
  }
  return { signal: undefined, cleanup: () => {} };
};

const fetchManualRedirectHop = async (
  targetUrl: string,
  method: "HEAD" | "GET"
): Promise<Response> => {
  const { signal, cleanup } = createTimeoutSignal(REQUEST_TIMEOUT_MS);
  try {
    return await fetch(targetUrl, {
      method,
      redirect: "manual",
      signal,
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
      },
    });
  } finally {
    cleanup();
  }
};

/**
 * Vercel Serverless Function: safely expands Google Maps short URLs on the server
 * to bypass browser CORS restrictions while enforcing strict SSRF protection
 * across every redirect hop.
 */
export default async function handler(
  req: ServerlessRequest,
  res: ServerlessResponse
): Promise<void> {
  const method = (req.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const rawUrl = extractRequestedUrl(req);
  if (!rawUrl || !isAllowedShortMapUrl(rawUrl)) {
    res.status(400).json({ error: "Invalid or unsupported map short URL" });
    return;
  }

  const originalUrl = rawUrl.trim();
  let currentUrl = originalUrl;
  let currentMethod: "HEAD" | "GET" = "HEAD";
  let hops = 0;

  try {
    while (hops <= MAX_REDIRECT_HOPS) {
      const response = await fetchManualRedirectHop(currentUrl, currentMethod);
      await response.body?.cancel?.().catch(() => {});

      if ((response.status === 403 || response.status === 405) && currentMethod === "HEAD") {
        currentMethod = "GET";
        continue;
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers?.get?.("location");
        if (!location) {
          if (currentMethod === "HEAD") {
            currentMethod = "GET";
            continue;
          }
          res.status(422).json({ error: "Redirect missing Location header" });
          return;
        }

        let nextUrl: string;
        try {
          nextUrl = new URL(location, currentUrl).toString();
        } catch {
          res.status(422).json({ error: "Invalid redirect target URL" });
          return;
        }

        if (!isAllowedRedirectHopUrl(nextUrl)) {
          res.status(422).json({ error: "Expanded URL is not a valid Google domain" });
          return;
        }

        hops += 1;
        if (hops > MAX_REDIRECT_HOPS) {
          res.status(502).json({ error: "Too many redirects while expanding short map URL" });
          return;
        }

        currentUrl = nextUrl;
        continue;
      }

      if (response.status >= 400) {
        res.status(502).json({ error: "Failed to expand short map URL" });
        return;
      }

      const finalUrl = response.url && response.url.trim() ? response.url.trim() : currentUrl;

      if (currentMethod === "HEAD" && isStillShortMapHost(finalUrl)) {
        currentMethod = "GET";
        continue;
      }

      if (!isValidExpandedGoogleUrl(finalUrl)) {
        res.status(422).json({ error: "Expanded URL is not a valid Google domain" });
        return;
      }

      res.setHeader("Cache-Control", CACHE_CONTROL_HEADER);
      res.status(200).json({ expandedUrl: finalUrl, originalUrl });
      return;
    }

    res.status(502).json({ error: "Too many redirects while expanding short map URL" });
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    res
      .status(isTimeout ? 504 : 502)
      .json({ error: "Failed to expand short map URL" });
  }
}
