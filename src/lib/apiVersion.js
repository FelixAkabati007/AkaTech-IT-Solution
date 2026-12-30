export const DEFAULT_API_VERSION = "v1";

/**
 * Builds an explicitly versioned API URL (e.g. "/api/v1/...", "/api/v2/...", "/api/v4/...").
 * Accepts any positive integer version (1..Infinity) or "v<N>" tag.
 */
export function withApiVersion(endpoint, version = DEFAULT_API_VERSION) {
  const raw = String(version ?? DEFAULT_API_VERSION).trim();
  const match = raw.match(/^v?([1-9]\d*)$/i);
  const versionTag = match ? `v${match[1]}` : DEFAULT_API_VERSION;

  const cleanEndpoint = String(endpoint || "").trim();
  if (!cleanEndpoint) {
    return `/api/${versionTag}`;
  }

  if (/^\/api\/v[1-9]\d*(?=\/|$)/i.test(cleanEndpoint)) {
    return cleanEndpoint.replace(/^\/api\/v[1-9]\d*/i, `/api/${versionTag}`);
  }

  if (cleanEndpoint.startsWith("/api/")) {
    return `/api/${versionTag}/${cleanEndpoint.slice("/api/".length)}`;
  }

  if (cleanEndpoint === "/api") {
    return `/api/${versionTag}`;
  }

  const normalized = cleanEndpoint.startsWith("/")
    ? cleanEndpoint
    : `/${cleanEndpoint}`;
  return `/api/${versionTag}${normalized}`;
}
