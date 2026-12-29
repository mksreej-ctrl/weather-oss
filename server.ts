import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { parseOpenMeteoResponse, parseWindyPointResponse } from './src/utils/weatherMath.ts';
import type { WeatherModel } from './src/types/weather.ts';

dotenv.config();

const parsedPort = Number.parseInt(process.env.PORT ?? '3000', 10);
const PORT = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Allowed upstream HTTPS origins (prevents SSRF)
const WINDY_POINT_URL = 'https://api.windy.com/api/point-forecast/v2';
const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const RAINVIEWER_MAPS_URL = 'https://api.rainviewer.com/public/weather-maps.json';
const NOMINATIM_REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse';

// Explicit allowlist of models supported across endpoints
const MODEL_CONFIG: Record<
  WeatherModel,
  { label: string; windyModel: string; openMeteoModel: string; providerNote: string }
> = {
  ecmwf: {
    label: 'ECMWF IFS',
    windyModel: 'gfs',
    openMeteoModel: 'ecmwf_ifs025',
    providerNote: 'Global 0.25° ECMWF numerical weather prediction',
  },
  gfs: {
    label: 'NOAA GFS',
    windyModel: 'gfs',
    openMeteoModel: 'gfs_seamless',
    providerNote: 'NOAA Global Forecast System',
  },
  icon: {
    label: 'DWD ICON',
    windyModel: 'icon',
    openMeteoModel: 'icon_seamless',
    providerNote: 'German Weather Service global ICON model',
  },
};

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const forecastCache = new Map<string, CacheEntry<unknown>>();
const geocodeCache = new Map<string, CacheEntry<unknown>>();
const radarCache: { entry: CacheEntry<unknown> | null } = { entry: null };

function getCached<T>(map: Map<string, CacheEntry<unknown>>, key: string): T | null {
  const hit = map.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    map.delete(key);
    return null;
  }
  return hit.data as T;
}

function setCached(map: Map<string, CacheEntry<unknown>>, key: string, data: unknown, ttlMs: number): void {
  if (map.size > 200) {
    const oldestKey = map.keys().next().value;
    if (oldestKey) map.delete(oldestKey);
  }
  map.set(key, { expiresAt: Date.now() + ttlMs, data });
}

function parseCoordinateParam(raw: unknown, min: number, max: number): number | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return Math.round(num * 10000) / 10000;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function createApp(options?: { disableVite?: boolean }) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(self)');
    next();
  });
  app.use(express.json({ limit: '64kb' }));

  // Lightweight health endpoint for startup and proxy checks
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // Public runtime configuration (never exposes private WINDY_POINT_API_KEY)
  app.get('/api/config', (_req: Request, res: Response) => {
    const windyPointKey = (process.env.WINDY_POINT_API_KEY ?? '').trim();
    const windyMapKey = (process.env.VITE_WINDY_MAP_API_KEY ?? process.env.WINDY_MAP_API_KEY ?? '').trim();

    res.json({
      windyPointConfigured: windyPointKey.length > 0,
      windyMapKeyConfigured: windyMapKey.length > 0,
      windyMapKey: windyMapKey.length > 0 ? windyMapKey : null,
      supportedModels: (Object.keys(MODEL_CONFIG) as WeatherModel[]).map((id) => ({
        id,
        label: MODEL_CONFIG[id].label,
        providerNote: MODEL_CONFIG[id].providerNote,
      })),
    });
  });

  // Primary forecast route: Windy Point Forecast API v2 when configured, else transparent Open-Meteo live NWP
  app.get('/api/forecast', async (req: Request, res: Response) => {
    const lat = parseCoordinateParam(req.query.lat, -90, 90);
    const lon = parseCoordinateParam(req.query.lon, -180, 180);
    const modelRaw = typeof req.query.model === 'string' ? req.query.model.trim() : 'ecmwf';

    if (lat === null || lon === null) {
      res.status(400).json({
        error: 'INVALID_COORDINATES',
        message: 'Provide valid numeric lat (-90 to 90) and lon (-180 to 180) parameters.',
      });
      return;
    }

    if (!Object.hasOwn(MODEL_CONFIG, modelRaw)) {
      res.status(400).json({
        error: 'UNSUPPORTED_MODEL',
        message: 'Supported weather models are: ecmwf, gfs, icon.',
      });
      return;
    }

    const model = modelRaw as WeatherModel;
    const modelInfo = MODEL_CONFIG[model];
    const windyPointKey = (process.env.WINDY_POINT_API_KEY ?? '').trim();
    const roundedKey = `${lat.toFixed(2)}:${lon.toFixed(2)}:${model}:${windyPointKey ? 'w' : 'o'}`;

    const cached = getCached<unknown>(forecastCache, roundedKey);
    if (cached) {
      res.json(cached);
      return;
    }

    if (windyPointKey) {
      try {
        const windyRes = await fetchWithTimeout(
          WINDY_POINT_URL,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              lat: Number(lat.toFixed(2)),
              lon: Number(lon.toFixed(2)),
              model: modelInfo.windyModel,
              parameters: ['temp', 'dewpoint', 'wind', 'windGust', 'rh', 'pressure', 'precip', 'lclouds', 'mclouds', 'hclouds'],
              levels: ['surface'],
              key: windyPointKey,
            }),
          },
          12_000
        );

        if (!windyRes.ok) {
          const text = await windyRes.text().catch(() => '');
          let detail = text.slice(0, 200);
          try {
            const parsedErr = JSON.parse(text) as { message?: string; error?: string };
            detail = parsedErr.message || parsedErr.error || detail;
          } catch {
            // keep raw snippet
          }
          res.status(windyRes.status === 401 || windyRes.status === 403 ? 401 : 502).json({
            error: windyRes.status === 401 || windyRes.status === 403 ? 'INVALID_API_KEY' : 'WINDY_API_ERROR',
            message:
              windyRes.status === 401 || windyRes.status === 403
                ? 'Windy Point Forecast API rejected the configured WINDY_POINT_API_KEY. Verify the key in your environment settings.'
                : `Windy Point Forecast API returned HTTP ${windyRes.status}${detail ? `: ${detail}` : '.'}`,
          });
          return;
        }

        const windyJson = (await windyRes.json()) as Record<string, unknown>;

        // Resolve local timezone cleanly via Open-Meteo metadata call (optional; falls back to UTC)
        let timezone = 'UTC';
        try {
          const tzRes = await fetchWithTimeout(
            `${OPEN_METEO_FORECAST_URL}?latitude=${lat}&longitude=${lon}&timezone=auto&forecast_days=1&current=temperature_2m`,
            {},
            4_000
          );
          if (tzRes.ok) {
            const tzJson = (await tzRes.json()) as { timezone?: string };
            if (typeof tzJson.timezone === 'string' && tzJson.timezone) timezone = tzJson.timezone;
          }
        } catch {
          timezone = 'UTC';
        }

        const actualModelLabel =
          model === 'ecmwf' && modelInfo.windyModel === 'gfs' ? 'NOAA GFS' : modelInfo.label;
        const bundle = parseWindyPointResponse(
          windyJson,
          lat,
          lon,
          modelInfo.windyModel,
          actualModelLabel,
          timezone
        );
        if (model === 'ecmwf' && modelInfo.windyModel === 'gfs') {
          bundle.warning =
            'ECMWF requires a paid Windy Point Forecast plan; displaying live NOAA GFS data from Windy Point Forecast API v2.';
        }

        setCached(forecastCache, roundedKey, bundle, 5 * 60_000);
        res.json(bundle);
        return;
      } catch (err) {
        const isAbort = err instanceof Error && err.name === 'AbortError';
        res.status(504).json({
          error: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
          message: isAbort
            ? 'Windy Point Forecast API timed out. Check network connectivity and retry.'
            : err instanceof Error
              ? `Failed to reach Windy Point Forecast API: ${err.message}`
              : 'Failed to reach Windy Point Forecast API.',
        });
        return;
      }
    }

    // No WINDY_POINT_API_KEY configured — transparently query Open-Meteo live NWP models
    try {
      const params = new URLSearchParams({
        latitude: lat.toString(),
        longitude: lon.toString(),
        models: modelInfo.openMeteoModel,
        timezone: 'auto',
        timeformat: 'unixtime',
        wind_speed_unit: 'ms',
        forecast_days: '7',
        current: [
          'temperature_2m',
          'relative_humidity_2m',
          'apparent_temperature',
          'dew_point_2m',
          'precipitation',
          'weather_code',
          'cloud_cover',
          'pressure_msl',
          'wind_speed_10m',
          'wind_direction_10m',
          'wind_gusts_10m',
          'is_day',
        ].join(','),
        hourly: [
          'temperature_2m',
          'relative_humidity_2m',
          'dew_point_2m',
          'apparent_temperature',
          'precipitation_probability',
          'precipitation',
          'weather_code',
          'pressure_msl',
          'cloud_cover',
          'visibility',
          'wind_speed_10m',
          'wind_direction_10m',
          'wind_gusts_10m',
          'is_day',
        ].join(','),
        daily: [
          'weather_code',
          'temperature_2m_max',
          'temperature_2m_min',
          'sunrise',
          'sunset',
          'precipitation_sum',
          'precipitation_probability_max',
          'wind_speed_10m_max',
          'wind_direction_10m_dominant',
        ].join(','),
      });

      let upstreamRes: globalThis.Response;
      try {
        upstreamRes = await fetchWithTimeout(`${OPEN_METEO_FORECAST_URL}?${params.toString()}`, {}, 10_000);
      } catch {
        // One short retry for transient network hiccups
        upstreamRes = await fetchWithTimeout(`${OPEN_METEO_FORECAST_URL}?${params.toString()}`, {}, 10_000);
      }

      if (!upstreamRes.ok) {
        // Fallback to Open-Meteo default best-match if specific model fails at region
        params.delete('models');
        const retryRes = await fetchWithTimeout(`${OPEN_METEO_FORECAST_URL}?${params.toString()}`, {}, 10_000);
        if (!retryRes.ok) {
          console.error(`Open-Meteo forecast error: HTTP ${upstreamRes.status} (retry HTTP ${retryRes.status})`);
          res.status(502).json({
            error: 'FORECAST_UNAVAILABLE',
            message: `Live forecast service returned HTTP ${retryRes.status}. Please try again shortly.`,
          });
          return;
        }
        const retryJson = (await retryRes.json()) as Record<string, unknown>;
        const bundle = parseOpenMeteoResponse(
          retryJson,
          lat,
          lon,
          'auto',
          'Best Match NWP',
          false,
          `${modelInfo.label} was unavailable for this coordinate; displaying live Best Match forecast.`
        );
        setCached(forecastCache, roundedKey, bundle, 5 * 60_000);
        res.json(bundle);
        return;
      }

      const rawJson = (await upstreamRes.json()) as Record<string, unknown>;
      const bundle = parseOpenMeteoResponse(rawJson, lat, lon, model, modelInfo.label, false, null);
      setCached(forecastCache, roundedKey, bundle, 5 * 60_000);
      res.json(bundle);
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      console.error('Forecast fetch failure:', err instanceof Error ? err.message : String(err));
      res.status(isAbort ? 504 : 502).json({
        error: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
        message: isAbort
          ? 'Forecast request timed out. Check your connection and try again.'
          : 'Unable to reach live meteorological forecast service.',
      });
    }
  });

  // City search / geocoding proxy
  app.get('/api/geocode', async (req: Request, res: Response) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (query.length < 2 || query.length > 80) {
      res.status(400).json({
        error: 'INVALID_QUERY',
        message: 'Enter at least 2 characters to search for a city.',
      });
      return;
    }

    const cacheKey = query.toLowerCase();
    const cached = getCached<unknown>(geocodeCache, cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      const params = new URLSearchParams({
        name: query,
        count: '8',
        language: 'en',
        format: 'json',
      });
      const upstream = await fetchWithTimeout(`${OPEN_METEO_GEO_URL}?${params.toString()}`, {}, 8_000);
      if (!upstream.ok) {
        res.status(502).json({
          error: 'GEOCODE_ERROR',
          message: `Location search service returned HTTP ${upstream.status}.`,
        });
        return;
      }
      const data = (await upstream.json()) as {
        results?: Array<{
          id: number;
          name: string;
          admin1?: string;
          country?: string;
          country_code?: string;
          latitude: number;
          longitude: number;
          timezone?: string;
          elevation?: number;
        }>;
      };
      const results = (data.results ?? []).map((item) => ({
        name: item.name,
        region: item.admin1,
        country: item.country ?? item.country_code ?? 'Unknown',
        countryCode: item.country_code,
        lat: Math.round(item.latitude * 10000) / 10000,
        lon: Math.round(item.longitude * 10000) / 10000,
        timezone: item.timezone,
        elevation: item.elevation,
        source: 'search',
      }));

      const payload = { results };
      setCached(geocodeCache, cacheKey, payload, 15 * 60_000);
      res.json(payload);
    } catch {
      res.status(502).json({
        error: 'GEOCODE_NETWORK_ERROR',
        message: 'Could not reach the location search service.',
      });
    }
  });

  // Reverse geocoding for map picks and browser geolocation
  app.get('/api/reverse-geocode', async (req: Request, res: Response) => {
    const lat = parseCoordinateParam(req.query.lat, -90, 90);
    const lon = parseCoordinateParam(req.query.lon, -180, 180);
    if (lat === null || lon === null) {
      res.status(400).json({ error: 'INVALID_COORDINATES', message: 'Invalid latitude or longitude.' });
      return;
    }

    const cacheKey = `rev:${lat.toFixed(2)}:${lon.toFixed(2)}`;
    const cached = getCached<unknown>(geocodeCache, cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      const params = new URLSearchParams({
        lat: lat.toString(),
        lon: lon.toString(),
        format: 'jsonv2',
        zoom: '10',
        'accept-language': 'en',
      });
      const upstream = await fetchWithTimeout(
        `${NOMINATIM_REVERSE_URL}?${params.toString()}`,
        { headers: { 'User-Agent': 'IsobarWeatherApp/1.0 (meteorological dashboard)' } },
        6_000
      );
      if (upstream.ok) {
        const json = (await upstream.json()) as {
          address?: {
            city?: string;
            town?: string;
            village?: string;
            municipality?: string;
            county?: string;
            state?: string;
            country?: string;
            country_code?: string;
          };
          name?: string;
        };
        const addr = json.address ?? {};
        const name =
          addr.city || addr.town || addr.village || addr.municipality || json.name || addr.county || `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;
        const result = {
          name,
          region: addr.state,
          country: addr.country ?? 'Coordinates',
          countryCode: addr.country_code?.toUpperCase(),
          lat,
          lon,
          source: 'map',
        };
        setCached(geocodeCache, cacheKey, result, 30 * 60_000);
        res.json(result);
        return;
      }
    } catch {
      // gracefully return clean coordinate label below
    }

    const fallback = {
      name: `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`,
      country: 'Open Water / Remote',
      lat,
      lon,
      source: 'map',
    };
    res.json(fallback);
  });

  // Live RainViewer radar timeline proxy (for Leaflet radar map mode)
  app.get('/api/radar', async (_req: Request, res: Response) => {
    if (radarCache.entry && Date.now() < radarCache.entry.expiresAt) {
      res.json(radarCache.entry.data);
      return;
    }

    try {
      const upstream = await fetchWithTimeout(RAINVIEWER_MAPS_URL, {}, 8_000);
      if (!upstream.ok) {
        res.status(502).json({ error: 'RADAR_ERROR', message: 'Unable to fetch live radar timeline.' });
        return;
      }
      const json = (await upstream.json()) as {
        host: string;
        generated: number;
        radar?: {
          past?: Array<{ time: number; path: string }>;
          nowcast?: Array<{ time: number; path: string }>;
        };
      };
      const payload = {
        host: json.host,
        generated: json.generated,
        past: json.radar?.past ?? [],
        nowcast: json.radar?.nowcast ?? [],
      };
      radarCache.entry = { data: payload, expiresAt: Date.now() + 5 * 60_000 };
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'RADAR_NETWORK_ERROR', message: 'Radar feed temporarily unreachable.' });
    }
  });

  if (!options?.disableVite) {
    if (!isProduction) {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        const indexHtml = path.join(distDir, 'index.html');
        if (fs.existsSync(indexHtml)) {
          res.sendFile(indexHtml);
        } else {
          res.status(404).send('Application build not found.');
        }
      });
    }
  }

  return app;
}

async function startServer() {
  const app = await createApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Isobar Weather server listening on http://localhost:${PORT}`);
  });
}

const isDirectEntry =
  typeof process.argv[1] === 'string' && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectEntry) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
