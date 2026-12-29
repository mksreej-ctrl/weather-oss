import { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { AppRuntimeConfig, WeatherForecastBundle } from '../types/weather';

interface DataSourceModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: AppRuntimeConfig | null;
  forecast: WeatherForecastBundle | null;
}

export function DataSourceModal({ isOpen, onClose, config, forecast }: DataSourceModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050B]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Data sources and Windy API configuration"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-slate-400/20 bg-[#0B1220] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-400/15 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-100">Windy API &amp; Data Sources</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close data sources dialog"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5 text-sm text-slate-300">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-4 border-b border-slate-400/10 pb-3">
              <div>
                <p className="font-medium text-slate-100">Point Forecast Feed</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {config?.windyPointConfigured
                    ? 'Connected directly to Windy Point Forecast API v2 via server proxy.'
                    : 'No WINDY_POINT_API_KEY detected. Using live Open-Meteo NWP feeds (ECMWF, GFS, ICON).'}
                </p>
              </div>
              <span
                className={`shrink-0 font-mono text-xs font-medium ${
                  config?.windyPointConfigured ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {config?.windyPointConfigured ? 'Windy v2 Active' : 'Open-Meteo Live'}
              </span>
            </div>

            <div className="flex items-start justify-between gap-4 border-b border-slate-400/10 pb-3">
              <div>
                <p className="font-medium text-slate-100">Global Weather Map</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {config?.windyMapKeyConfigured
                    ? 'Running Windy Map Forecast SDK with toggleable wind particle lines (off by default to prevent white trail washout) alongside the Leaflet RainViewer radar picker.'
                    : 'No VITE_WINDY_MAP_API_KEY configured. Running Windy.com v41 embed fallback alongside the Leaflet RainViewer radar picker.'}
                </p>
              </div>
              <span
                className={`shrink-0 font-mono text-xs font-medium ${
                  config?.windyMapKeyConfigured ? 'text-emerald-300' : 'text-cyan-300'
                }`}
              >
                {config?.windyMapKeyConfigured ? 'Windy SDK Active' : 'Windy v41 Embed'}
              </span>
            </div>

            {forecast && (
              <div className="flex items-start justify-between gap-4 pb-1">
                <div>
                  <p className="font-medium text-slate-100">Active Forecast Bundle</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {forecast.providerLabel} · Model {forecast.modelLabel}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-xs text-slate-400 tabular-nums">
                  {forecast.hourly.length}h / {forecast.daily.length}d
                </span>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-400/15 bg-slate-950/60 p-4">
            <p className="text-xs font-semibold text-slate-200">Environment variables for direct Windy API access</p>
            <pre className="mt-2 overflow-x-auto font-mono text-xs leading-relaxed text-cyan-200">
{`WINDY_POINT_API_KEY="your_server_side_key"
VITE_WINDY_MAP_API_KEY="your_domain_restricted_map_key"`}
            </pre>
            <p className="mt-2.5 text-xs text-slate-400 leading-relaxed">
              The Point Forecast key remains strictly on the Node.js server and is never sent to the browser.
              The Map Forecast key is restricted to your allowed domain in the Windy developer portal.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <a
              href="https://api.windy.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
            >
              Windy API Portal <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <a
              href="https://api.windy.com/map-forecast/docs"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
            >
              Map Forecast Docs <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <a
              href="https://api.windy.com/point-forecast/docs"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
            >
              Point Forecast Docs <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
