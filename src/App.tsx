import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Info,
  LocateFixed,
  RefreshCw,
} from 'lucide-react';
import { DEFAULT_LOCATION, GLOBAL_STATIONS, WEATHER_MODELS } from './config/weather';
import type {
  AppRuntimeConfig,
  GeoLocation,
  MapOverlayLayer,
  TempUnit,
  WeatherForecastBundle,
  WeatherModel,
  WindUnit,
} from './types/weather';
import {
  fetchForecast,
  fetchRuntimeConfig,
  reverseGeocode,
} from './services/weatherApi';
import { formatLocalTime } from './utils/weatherMath';
import { Header } from './components/Header';
import { CurrentConditions } from './components/CurrentConditions';
import { WeatherMap } from './components/WeatherMap';
import { HourlyForecast } from './components/HourlyForecast';
import { DailyForecast } from './components/DailyForecast';
import { LocationSearchModal } from './components/LocationSearchModal';
import { DataSourceModal } from './components/DataSourceModal';

const STORAGE_KEYS = {
  location: 'isobar.location.v1',
  tempUnit: 'isobar.tempUnit.v1',
  windUnit: 'isobar.windUnit.v1',
  model: 'isobar.model.v1',
} as const;

function readSavedLocation(): GeoLocation {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.location);
    if (!raw) return DEFAULT_LOCATION;
    const parsed = JSON.parse(raw) as Partial<GeoLocation>;
    if (
      typeof parsed.lat === 'number' &&
      Number.isFinite(parsed.lat) &&
      typeof parsed.lon === 'number' &&
      Number.isFinite(parsed.lon) &&
      typeof parsed.name === 'string' &&
      parsed.name.trim()
    ) {
      return {
        name: parsed.name,
        region: typeof parsed.region === 'string' ? parsed.region : undefined,
        country: typeof parsed.country === 'string' ? parsed.country : 'Unknown',
        countryCode: typeof parsed.countryCode === 'string' ? parsed.countryCode : undefined,
        lat: parsed.lat,
        lon: parsed.lon,
        timezone: typeof parsed.timezone === 'string' ? parsed.timezone : undefined,
        source: parsed.source,
      };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LOCATION;
}

function readSavedPref<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const val = localStorage.getItem(key) as T | null;
    if (val && allowed.includes(val)) return val;
  } catch {
    // ignore
  }
  return fallback;
}

export default function App() {
  const [config, setConfig] = useState<AppRuntimeConfig | null>(null);
  const [location, setLocation] = useState<GeoLocation>(() => readSavedLocation());
  const [tempUnit, setTempUnit] = useState<TempUnit>(() => readSavedPref(STORAGE_KEYS.tempUnit, ['C', 'F'], 'C'));
  const [windUnit, setWindUnit] = useState<WindUnit>(() =>
    readSavedPref(STORAGE_KEYS.windUnit, ['km/h', 'm/s', 'kt', 'mph'], 'km/h')
  );
  const [model, setModel] = useState<WeatherModel>(() =>
    readSavedPref(STORAGE_KEYS.model, ['ecmwf', 'gfs', 'icon'], 'ecmwf')
  );
  const [mapLayer, setMapLayer] = useState<MapOverlayLayer>('wind');

  const [forecast, setForecast] = useState<WeatherForecastBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const abortRef = useRef<AbortController | null>(null);

  const envMapKey = (import.meta.env.VITE_WINDY_MAP_API_KEY as string | undefined)?.trim() || null;
  const windyMapKey = envMapKey || config?.windyMapKey || null;

  // Load safe server configuration once
  useEffect(() => {
    const controller = new AbortController();
    fetchRuntimeConfig(controller.signal)
      .then(setConfig)
      .catch(() => {
        // Non-fatal; backend still serves forecast routes
      });
    return () => controller.abort();
  }, []);

  // Persist user preferences in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.location, JSON.stringify(location));
    } catch {
      // ignore
    }
  }, [location]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.tempUnit, tempUnit);
      localStorage.setItem(STORAGE_KEYS.windUnit, windUnit);
      localStorage.setItem(STORAGE_KEYS.model, model);
    } catch {
      // ignore
    }
  }, [tempUnit, windUnit, model]);

  // Fetch live forecast whenever location, model, or manual refresh changes
  useEffect(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    fetchForecast(location.lat, location.lon, model, controller.signal)
      .then((bundle) => {
        setForecast(bundle);
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Failed to load weather forecast.');
        setLoading(false);
      });

    return () => controller.abort();
  }, [location.lat, location.lon, model, refreshTick]);

  const handleSelectLocation = useCallback((loc: GeoLocation) => {
    setGeoError(null);
    setLocation(loc);
  }, []);

  const handlePickMapLocation = useCallback(async (lat: number, lon: number) => {
    setGeoError(null);
    setLocation({
      name: `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`,
      country: 'Resolving location…',
      lat,
      lon,
      source: 'map',
    });
    try {
      const resolved = await reverseGeocode(lat, lon);
      setLocation((cur) =>
        Math.abs(cur.lat - lat) < 0.001 && Math.abs(cur.lon - lon) < 0.001 ? resolved : cur
      );
    } catch {
      setLocation((cur) =>
        Math.abs(cur.lat - lat) < 0.001 && Math.abs(cur.lon - lon) < 0.001
          ? { ...cur, country: 'Selected Coordinates' }
          : cur
      );
    }
  }, []);

  const handleUseGeolocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by this browser. Search for a city instead.');
      return;
    }
    setGeoLoading(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Math.round(pos.coords.latitude * 10000) / 10000;
        const lon = Math.round(pos.coords.longitude * 10000) / 10000;
        try {
          const resolved = await reverseGeocode(lat, lon);
          setLocation({ ...resolved, source: 'geolocation' });
        } catch {
          setLocation({
            name: `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`,
            country: 'Current Location',
            lat,
            lon,
            source: 'geolocation',
          });
        } finally {
          setGeoLoading(false);
          setSearchOpen(false);
        }
      },
      (geoErr) => {
        setGeoLoading(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setGeoError('Location permission denied. Search manually or click on the radar map.');
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setGeoError('Location request timed out. Try again or search manually.');
        } else {
          setGeoError('Unable to determine your location right now. Search manually instead.');
        }
      },
      { timeout: 10_000, maximumAge: 300_000 }
    );
  }, []);

  return (
    <div id="overview" className="min-h-screen flex flex-col">
      <Header onOpenSearch={() => setSearchOpen(true)} />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-5">
        {/* Compact workspace command toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <button
              type="button"
              onClick={handleUseGeolocation}
              disabled={geoLoading}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-400/15 bg-slate-900/60 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/40 hover:text-white disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LocateFixed className={`h-3.5 w-3.5 text-cyan-400 ${geoLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Locate</span>
            </button>

            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              disabled={loading}
              aria-label="Refresh forecast data"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-400/15 bg-slate-900/60 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/40 hover:text-white disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-cyan-400' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setSourceModalOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-400/15 bg-slate-900/60 px-3 text-xs font-medium text-slate-300 transition-colors hover:border-cyan-400/40 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Info className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
              <span>
                {forecast?.provider === 'windy-point-v2'
                  ? 'Windy API v2'
                  : 'Source: Open-Meteo'}
              </span>
            </button>

            {forecast && (
              <span className="hidden lg:inline font-mono text-[11px] text-slate-400 tabular-nums pl-1">
                Updated {formatLocalTime(forecast.fetchedAt, forecast.timezone)}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Model selector */}
            <div
              role="group"
              aria-label="Atmospheric model"
              className="inline-flex items-center rounded-lg border border-slate-400/15 bg-slate-900/70 p-0.5"
            >
              {WEATHER_MODELS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setModel(m.id)}
                  aria-pressed={model === m.id}
                  className={`h-8 rounded-md px-2.5 font-mono text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    model === m.id
                      ? 'bg-cyan-500/20 text-cyan-200'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Temperature unit switch */}
            <div
              role="group"
              aria-label="Temperature unit"
              className="inline-flex items-center rounded-lg border border-slate-400/15 bg-slate-900/70 p-0.5"
            >
              {(['C', 'F'] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  onClick={() => setTempUnit(unit)}
                  aria-pressed={tempUnit === unit}
                  className={`h-8 w-9 rounded-md font-mono text-xs font-medium transition-colors cursor-pointer ${
                    tempUnit === unit
                      ? 'bg-blue-500/25 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  °{unit}
                </button>
              ))}
            </div>

            {/* Wind unit selector */}
            <label htmlFor="wind-unit-select" className="sr-only">
              Wind speed unit
            </label>
            <select
              id="wind-unit-select"
              value={windUnit}
              onChange={(e) => setWindUnit(e.target.value as WindUnit)}
              className="h-9 rounded-lg border border-slate-400/15 bg-slate-900/70 px-2.5 font-mono text-xs text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
            >
              <option value="km/h">km/h</option>
              <option value="m/s">m/s</option>
              <option value="kt">kt</option>
              <option value="mph">mph</option>
            </select>
          </div>
        </div>

        {/* Inline geolocation notice when triggered from main toolbar */}
        {geoError && !searchOpen && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-lg border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
          >
            <span>{geoError}</span>
            <button
              type="button"
              onClick={() => setGeoError(null)}
              className="text-amber-300 underline hover:text-white cursor-pointer whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Explicit error state — never substitutes fabricated weather readings */}
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-400/30 bg-rose-500/10 px-5 py-4 text-sm text-rose-100"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-300 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-medium">Unable to retrieve live forecast data</p>
                <p className="mt-0.5 text-xs text-rose-200/90">{error}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSourceModalOpen(true)}
                className="h-9 rounded-lg border border-rose-300/30 px-3 text-xs font-medium text-rose-100 hover:bg-rose-500/20 cursor-pointer"
              >
                Check API Settings
              </button>
              <button
                type="button"
                onClick={() => setRefreshTick((t) => t + 1)}
                className="h-9 rounded-lg bg-rose-500/25 px-3 text-xs font-medium text-white hover:bg-rose-500/35 cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {/* Optional forecast model notice */}
        {forecast?.warning && !error && (
          <div className="rounded-lg border border-sky-400/20 bg-sky-500/8 px-4 py-2 text-xs text-sky-200">
            {forecast.warning}
          </div>
        )}

        {/* Subtle quick-jump global monitoring stations */}
        <nav
          aria-label="Quick global stations"
          className="slim-scroll flex items-center gap-1 overflow-x-auto pb-0.5"
        >
          {GLOBAL_STATIONS.slice(0, 6).map((station) => {
            const isActive =
              Math.abs(station.lat - location.lat) < 0.05 &&
              Math.abs(station.lon - location.lon) < 0.05;
            return (
              <button
                key={station.name}
                type="button"
                onClick={() => handleSelectLocation(station)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-cyan-500/14 text-cyan-200 border border-cyan-400/25'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/45 border border-transparent'
                }`}
              >
                {station.name}
              </button>
            );
          })}
        </nav>

        {/* Current conditions hero or calibrated loading skeleton */}
        {loading && !forecast ? (
          <div
            aria-label="Loading current weather conditions"
            className="panel-surface rounded-2xl h-[296px] animate-pulse"
          />
        ) : forecast ? (
          <CurrentConditions
            location={location}
            forecast={forecast}
            tempUnit={tempUnit}
            windUnit={windUnit}
          />
        ) : null}

        {/* Interactive Global Weather Map (centerpiece feature) */}
        <WeatherMap
          location={location}
          activeLayer={mapLayer}
          activeModel={model}
          tempUnit={tempUnit}
          windUnit={windUnit}
          windyMapKey={windyMapKey}
          onChangeLayer={setMapLayer}
          onPickLocation={handlePickMapLocation}
        />

        {/* Hourly Forecast & Atmospheric Charts */}
        {forecast && (
          <HourlyForecast forecast={forecast} tempUnit={tempUnit} windUnit={windUnit} />
        )}

        {/* 7-Day Forecast Outlook */}
        {forecast && (
          <DailyForecast forecast={forecast} tempUnit={tempUnit} windUnit={windUnit} />
        )}
      </main>

      {/* Clean attribution footer honoring Windy and meteorological source credits */}
      <footer className="mt-8 border-t border-slate-400/12 bg-[#060B14]/70">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-5 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-slate-300">Isobar Weather</span>
            <span aria-hidden="true">·</span>
            <span>
              Maps &amp; visualization powered by{' '}
              <a
                href="https://www.windy.com/"
                target="_blank"
                rel="noreferrer"
                className="text-cyan-300 hover:underline"
              >
                Windy.com
              </a>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Forecast models: ECMWF, NOAA GFS, DWD ICON
              {forecast?.provider === 'open-meteo' ? ' via Open-Meteo' : ' via Windy API'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSourceModalOpen(true)}
            className="text-slate-300 hover:text-cyan-200 underline-offset-4 hover:underline cursor-pointer"
          >
            API Configuration &amp; Credits
          </button>
        </div>
      </footer>

      <LocationSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectLocation={handleSelectLocation}
        onUseGeolocation={handleUseGeolocation}
        geoLoading={geoLoading}
        geoError={geoError}
      />

      <DataSourceModal
        isOpen={sourceModalOpen}
        onClose={() => setSourceModalOpen(false)}
        config={config}
        forecast={forecast}
      />
    </div>
  );
}
