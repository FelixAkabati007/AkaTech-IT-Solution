const POSITIVE_INT_VERSION_RE = /^v?([1-9]\d*)$/i;
const API_VERSION_PATH_RE = /^\/api\/(v(?:-?\d+(?:\.\d+)?|[^/?#]*\d[^/?#]*))(\/.*)?$/i;

/**
 * Normalizes a requested API version string (e.g. "v1", "2", "v4", "v99999")
 * into a canonical { valid, tag, numberString, numeric } descriptor.
 * Supports every positive integer >= 1 (v1, v2, v3, v4, ... up to infinity).
 */
function parseApiVersion(raw) {
  if (raw === undefined || raw === null || raw === "") {
    return { valid: true, tag: "v1", numberString: "1", numeric: 1, explicit: false };
  }

  const trimmed = String(raw).trim();
  const match = trimmed.match(POSITIVE_INT_VERSION_RE);
  if (!match) {
    return {
      valid: false,
      raw: trimmed,
      error: `Invalid API version "${trimmed}". Supported versions are positive integers from v1 to v∞ (e.g. v1, v2, v3, v4, ...).`,
    };
  }

  const numberString = match[1];
  const parsedNum = Number(numberString);
  return {
    valid: true,
    tag: `v${numberString}`,
    numberString,
    numeric: Number.isSafeInteger(parsedNum) ? parsedNum : Number.MAX_SAFE_INTEGER,
    explicit: true,
  };
}

/**
 * Express middleware enabling extensible path-based (/api/v1/..., /api/v2/..., ..., /api/vN/...)
 * and header-based (X-API-Version / Accept-Version) API versioning up to infinity,
 * while preserving unversioned /api/... routes (defaulting to v1).
 */
function apiVersioningMiddleware(req, res, next) {
  if (!req.url || !req.url.startsWith("/api")) {
    return next();
  }

  const [pathname, query = ""] = req.url.split("?");
  const pathMatch = pathname.match(API_VERSION_PATH_RE);
  const headerVersion =
    req.headers["x-api-version"] || req.headers["accept-version"];

  let descriptor;
  if (pathMatch) {
    const versionSegment = pathMatch[1];
    descriptor = parseApiVersion(versionSegment);
    if (!descriptor.valid) {
      return res.status(400).json({
        error: "Unsupported API Version",
        message: descriptor.error,
        supportedVersions: "v1..v∞",
      });
    }
    const restPath = pathMatch[2] || "";
    const rewrittenPath = `/api${restPath}` || "/api";
    req.url = query ? `${rewrittenPath}?${query}` : rewrittenPath;
  } else if (headerVersion) {
    descriptor = parseApiVersion(headerVersion);
    if (!descriptor.valid) {
      return res.status(400).json({
        error: "Unsupported API Version",
        message: descriptor.error,
        supportedVersions: "v1..v∞",
      });
    }
  } else {
    descriptor = parseApiVersion(null);
  }

  req.apiVersion = descriptor.tag;
  req.apiVersionNumber = descriptor.numberString;
  req.apiVersionNumeric = descriptor.numeric;
  req.isExplicitlyVersioned = Boolean(descriptor.explicit);

  res.setHeader("X-API-Version", descriptor.tag);
  res.setHeader("X-API-Supported-Versions", "v1..vInfinity");

  return next();
}

/**
 * Helper for route handlers that want to customize responses per version
 * while automatically inheriting the closest lower version or default handler.
 */
function versionedHandler(versionMap, defaultHandler) {
  const normalizedEntries = Object.entries(versionMap || {})
    .map(([key, handler]) => {
      const parsed = parseApiVersion(key);
      return parsed.valid ? [parsed.numeric, handler] : null;
    })
    .filter(Boolean)
    .sort((a, b) => b[0] - a[0]);

  return (req, res, next) => {
    const requested = req.apiVersionNumeric || 1;
    const matched = normalizedEntries.find(([ver]) => ver <= requested);
    const handler = matched ? matched[1] : defaultHandler;
    if (typeof handler !== "function") {
      return next();
    }
    return handler(req, res, next);
  };
}

module.exports = {
  parseApiVersion,
  apiVersioningMiddleware,
  versionedHandler,
};
