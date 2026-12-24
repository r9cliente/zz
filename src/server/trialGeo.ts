import {
  resolveGeoFallbackFromContext,
  sanitizeGeoLocation,
  type InstallationGeoLocation,
} from '../shared/trialLicense.js';

interface CachedGeo {
  geo: InstallationGeoLocation;
  expiresAt: number;
}

const GEO_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const GEO_CACHE_MAX_SIZE = 2000;
const geoCache = new Map<string, CachedGeo>();

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export function extractRawClientIp(
  forwardedForHeader: unknown,
  fallbackIp: string | undefined,
): string {
  const raw =
    (typeof forwardedForHeader === 'string' ? forwardedForHeader : '') ||
    (Array.isArray(forwardedForHeader) ? String(forwardedForHeader[0] || '') : '') ||
    fallbackIp ||
    '';
  return raw.split(',')[0].trim().replace(/^::ffff:/i, '');
}

/**
 * Returns true only when the IP is a valid publicly routable address.
 * Blocks loopback, RFC1918 private ranges, link-local, CGNAT, and multicast to prevent SSRF.
 */
export function isPublicRoutableIp(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^::ffff:/i, '');
  if (!ip) return false;

  const v4 = IPV4_RE.exec(ip);
  if (v4) {
    const [a, b, c, d] = [Number(v4[1]), Number(v4[2]), Number(v4[3]), Number(v4[4])];
    if (a > 255 || b > 255 || c > 255 || d > 255) return false;
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    if (a === 198 && b === 51 && c === 100) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    if (a >= 224) return false;
    return true;
  }

  // Basic IPv6 public check
  if (ip.includes(':') && /^[0-9a-f:]+$/i.test(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return false;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return false;
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return false;
    }
    if (lower.startsWith('ff') || lower.startsWith('2001:db8:')) return false;
    return true;
  }

  return false;
}

function readHeader(headers: Record<string, unknown> | undefined, name: string): string {
  if (!headers) return '';
  const val = headers[name] ?? headers[name.toLowerCase()];
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0].trim();
  return '';
}

function safeDecodeCity(raw: string): string {
  if (!raw) return '';
  try {
    return decodeURIComponent(raw).slice(0, 64);
  } catch {
    return raw.slice(0, 64);
  }
}

export function extractGeoFromProxyHeaders(
  headers: Record<string, unknown> | undefined,
): InstallationGeoLocation | undefined {
  if (!headers) return undefined;
  const nowIso = new Date().toISOString();

  // Cloudflare headers
  const cfLat = readHeader(headers, 'cf-iplatitude');
  const cfLng = readHeader(headers, 'cf-iplongitude');
  if (cfLat && cfLng) {
    const geo = sanitizeGeoLocation({
      lat: Number(cfLat),
      lng: Number(cfLng),
      city: safeDecodeCity(readHeader(headers, 'cf-ipcity')),
      region: readHeader(headers, 'cf-region-code') || readHeader(headers, 'cf-region'),
      country: readHeader(headers, 'cf-ipcountry'),
      countryCode: readHeader(headers, 'cf-ipcountry'),
      source: 'geo_header',
      updatedAt: nowIso,
    });
    if (geo) return geo;
  }

  // Vercel headers
  const vLat = readHeader(headers, 'x-vercel-ip-latitude');
  const vLng = readHeader(headers, 'x-vercel-ip-longitude');
  if (vLat && vLng) {
    const geo = sanitizeGeoLocation({
      lat: Number(vLat),
      lng: Number(vLng),
      city: safeDecodeCity(readHeader(headers, 'x-vercel-ip-city')),
      region: readHeader(headers, 'x-vercel-ip-country-region'),
      country: readHeader(headers, 'x-vercel-ip-country'),
      countryCode: readHeader(headers, 'x-vercel-ip-country'),
      source: 'geo_header',
      updatedAt: nowIso,
    });
    if (geo) return geo;
  }

  // Google App Engine / Cloud Run geo header (when enabled)
  const aeLatLng = readHeader(headers, 'x-appengine-citylatlong');
  if (aeLatLng && aeLatLng.includes(',')) {
    const [latStr, lngStr] = aeLatLng.split(',');
    const geo = sanitizeGeoLocation({
      lat: Number(latStr),
      lng: Number(lngStr),
      city: safeDecodeCity(readHeader(headers, 'x-appengine-city')),
      region: readHeader(headers, 'x-appengine-region'),
      country: readHeader(headers, 'x-appengine-country'),
      countryCode: readHeader(headers, 'x-appengine-country'),
      source: 'geo_header',
      updatedAt: nowIso,
    });
    if (geo) return geo;
  }

  return undefined;
}

function setCache(key: string, geo: InstallationGeoLocation) {
  if (geoCache.size >= GEO_CACHE_MAX_SIZE) {
    const firstKey = geoCache.keys().next().value;
    if (firstKey) geoCache.delete(firstKey);
  }
  geoCache.set(key, { geo, expiresAt: Date.now() + GEO_CACHE_TTL_MS });
}

export async function resolveInstallationGeo(input: {
  headers?: Record<string, unknown>;
  clientIp?: string;
  cityState?: string;
  timezone?: string;
}): Promise<InstallationGeoLocation | undefined> {
  // 1. Trusted reverse-proxy GeoIP headers (zero outbound calls)
  const fromHeaders = extractGeoFromProxyHeaders(input.headers);
  if (fromHeaders) return fromHeaders;

  // 2. Public GeoIP lookup (strictly public routable IPs only, cached in memory)
  const cleanIp = extractRawClientIp(undefined, input.clientIp);
  if (cleanIp && isPublicRoutableIp(cleanIp)) {
    const cached = geoCache.get(cleanIp);
    if (cached && cached.expiresAt > Date.now()) {
      return { ...cached.geo, updatedAt: new Date().toISOString() };
    }
    try {
      const url = `https://ipwho.is/${encodeURIComponent(cleanIp)}`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(2500),
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const json = (await res.json()) as Record<string, unknown>;
        if (json.success !== false) {
          const geo = sanitizeGeoLocation({
            lat: Number(json.latitude),
            lng: Number(json.longitude),
            city: typeof json.city === 'string' ? json.city : '',
            region: typeof json.region_code === 'string'
              ? json.region_code
              : typeof json.region === 'string'
                ? json.region
                : '',
            country: typeof json.country === 'string' ? json.country : '',
            countryCode: typeof json.country_code === 'string' ? json.country_code : '',
            source: 'geo_ip',
            updatedAt: new Date().toISOString(),
          });
          if (geo) {
            setCache(cleanIp, geo);
            return geo;
          }
        }
      }
    } catch {
      // Silently fall back to city/timezone lookup
    }
  }

  // 3. Fallback from city/state or timezone so local/LAN installations still ping on the map
  return resolveGeoFallbackFromContext(input.cityState, input.timezone);
}
