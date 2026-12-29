import { useEffect, useRef, useState } from 'react';
import { Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import { GLOBAL_STATIONS } from '../config/weather';
import type { GeoLocation } from '../types/weather';
import { searchLocations } from '../services/weatherApi';
import { formatCoordPair, parseCoordinates } from '../utils/weatherMath';

interface LocationSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectLocation: (loc: GeoLocation) => void;
  onUseGeolocation: () => void;
  geoLoading: boolean;
  geoError: string | null;
}

export function LocationSearchModal({
  isOpen,
  onClose,
  onSelectLocation,
  onUseGeolocation,
  geoLoading,
  geoError,
}: LocationSearchModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeoLocation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setError(null);
      setLoading(false);
      return;
    }

    // Check direct latitude/longitude coordinates first
    const coordCheck = parseCoordinates(trimmed);
    if (coordCheck) {
      setLoading(false);
      if ('error' in coordCheck && coordCheck.error) {
        setError(coordCheck.error);
        setResults([]);
      } else if (typeof coordCheck.lat === 'number' && typeof coordCheck.lon === 'number') {
        setError(null);
        setResults([
          {
            name: formatCoordPair(coordCheck.lat, coordCheck.lon),
            country: 'Direct Coordinates',
            lat: coordCheck.lat,
            lon: coordCheck.lon,
            source: 'coordinates',
          },
        ]);
      }
      return;
    }

    if (trimmed.length < 2) {
      setResults([]);
      setError(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const debounce = window.setTimeout(async () => {
      try {
        const list = await searchLocations(trimmed, controller.signal);
        setResults(list);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError(err instanceof Error ? err.message : 'Search failed. Try again.');
          setResults([]);
        }
      } finally {
        setLoading(false);
      }
    }, 280);

    return () => {
      window.clearTimeout(debounce);
      controller.abort();
    };
  }, [query, isOpen]);

  if (!isOpen) return null;

  const trimmed = query.trim();
  const handleSelect = (loc: GeoLocation) => {
    onSelectLocation(loc);
    setQuery('');
    setResults([]);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (results.length > 0) {
      handleSelect(results[0]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#02050B]/75 p-4 pt-16 sm:pt-24 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Search city or coordinates"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-400/20 bg-[#0B1220] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="flex items-center gap-3 border-b border-slate-400/15 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
          <label htmlFor="location-search-input" className="sr-only">
            City name or latitude, longitude coordinates
          </label>
          <input
            ref={inputRef}
            id="location-search-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search city or coordinates (e.g. 51.5074, -0.1278)"
            className="flex-1 bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          {loading && <Loader2 className="h-4 w-4 animate-spin text-cyan-400 shrink-0" aria-hidden="true" />}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location search"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </form>

        <div className="border-b border-slate-400/12 px-4 py-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onUseGeolocation}
            disabled={geoLoading}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-3 text-xs font-medium text-cyan-200 transition-colors hover:bg-cyan-500/20 disabled:opacity-60 cursor-pointer"
          >
            {geoLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Use My Current Location</span>
          </button>
          <span className="text-[11px] text-slate-500">Decimal or N/S/E/W</span>
        </div>

        {geoError && (
          <div className="border-b border-amber-400/20 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            {geoError}
          </div>
        )}

        <div className="slim-scroll max-h-[360px] overflow-y-auto p-2">
          {error && (
            <p className="px-3 py-4 text-sm text-rose-300" role="alert">
              {error}
            </p>
          )}

          {!error && trimmed.length >= 2 && !loading && results.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-slate-400">
              No matching locations found for “{trimmed}”. Try a city name or coordinates like{' '}
              <span className="font-mono text-slate-200">49.81, 16.79</span>.
            </p>
          )}

          {results.length > 0 && (
            <div>
              <p className="px-3 py-1.5 text-[11px] font-medium text-slate-400">Search results</p>
              {results.map((loc) => (
                <button
                  key={`${loc.lat}-${loc.lon}-${loc.name}`}
                  type="button"
                  onClick={() => handleSelect(loc)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-slate-800/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <MapPin className="h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-100">
                        {loc.name}
                      </span>
                      <span className="block truncate text-xs text-slate-400">
                        {loc.region && loc.region !== loc.name ? `${loc.region}, ` : ''}
                        {loc.country}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                    {formatCoordPair(loc.lat, loc.lon)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {!trimmed && (
            <div>
              <p className="px-3 py-1.5 text-[11px] font-medium text-slate-400">Global reference stations</p>
              {GLOBAL_STATIONS.map((loc) => (
                <button
                  key={`${loc.name}-${loc.countryCode}`}
                  type="button"
                  onClick={() => handleSelect(loc)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-slate-800/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <MapPin className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-100">
                        {loc.name}
                      </span>
                      <span className="block truncate text-xs text-slate-400">{loc.country}</span>
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                    {formatCoordPair(loc.lat, loc.lon)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
