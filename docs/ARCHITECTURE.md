# Architecture

Isobar Weather (`weather-oss`) is a full-stack TypeScript web application pairing a single Express backend (`server.ts`) with a React 19 + Vite + Tailwind CSS v4 frontend (`src/`).

## High-Level Data Flow

```text
Browser (React 19 + Vite SPA)
  ├── GET /api/config           ──► Express (server.ts) ──► Capability flags + public map key
  ├── GET /api/forecast         ──► Express (server.ts) ──► Windy Point v2 OR Open-Meteo NWP
  ├── GET /api/geocode          ──► Express (server.ts) ──► Open-Meteo Geocoding API
  ├── GET /api/reverse-geocode  ──► Express (server.ts) ──► OpenStreetMap Nominatim
  ├── GET /api/radar            ──► Express (server.ts) ──► RainViewer public timeline API
  │
  └── Interactive Map Layer (src/components/WeatherMap.tsx)
        ├── Windy Map Forecast SDK (when VITE_WINDY_MAP_API_KEY is set)
        │     └── Defaults animated wind particles OFF (`particlesAnim: 'off'`)
        ├── Windy v41 Embed Fallback (when no map key is set or SDK fails)
        └── Leaflet + Esri Dark Gray Tiles + RainViewer Radar Picker
```

## Directory Structure

```text
.
├── server.ts                       # Express backend, API proxies, Vite dev middleware, static prod server
├── server.test.ts                  # Offline Express API integration tests (node:test)
├── src/
│   ├── App.tsx                     # Root state orchestration, saved location/units, quick station bar
│   ├── main.tsx                    # React entry point
│   ├── index.css                   # Tailwind v4 entry + theme tokens/utility classes
│   ├── components/
│   │   ├── Header.tsx              # Sticky top bar + section navigation + Search City button
│   │   ├── CurrentConditions.tsx   # Current metrics, wind compass rose, solar arc, atmospheric meters
│   │   ├── WeatherMap.tsx          # Windy SDK / Windy embed / Leaflet RainViewer radar map
│   │   ├── HourlyForecast.tsx      # Scrollable hourly strip + Recharts metric curves
│   │   ├── DailyForecast.tsx       # Expandable 7-day forecast list with range bars
│   │   ├── LocationSearchModal.tsx # Debounced geocoding, direct coordinates, browser geolocation
│   │   ├── DataSourceModal.tsx     # Transparent provider status and env var documentation
│   │   └── WeatherIcon.tsx         # Lucide weather icon mapper
│   ├── config/weather.ts           # Model metadata, map layers, legends, reference stations
│   ├── services/weatherApi.ts      # Typed frontend API client with retry on transient 502/503/504
│   ├── types/weather.ts            # Shared TypeScript interfaces and union types
│   └── utils/
│       ├── weatherMath.ts          # Meteorological math, converters, validators, API parsers
│       └── weatherMath.test.ts     # Executable unit tests (node:test)
├── docs/                           # API, architecture, and roadmap documentation
└── .github/                        # CI workflow, issue templates, PR template, label guide
```

## Design Decisions

1. **Native Node 22 execution for `server.ts`:** Server-side relative imports use explicit `.ts` extensions (`./src/utils/weatherMath.ts`), and `vite` is loaded dynamically only outside `NODE_ENV=production` so `node server.ts` starts cleanly without compiling a separate backend bundle.
2. **Honest meteorological data normalization:** Both Windy Point Forecast v2 and Open-Meteo responses normalize into `WeatherForecastBundle`. Unavailable parameters remain `null` and render as `—` or `N/A` rather than synthetic placeholders.
3. **White wind-particle washout mitigation:** Windy's particle canvas defaults to `particlesAnim: 'on'`, which can accumulate white trails on browsers/GPUs with alpha-compositing glitches. In SDK mode, Isobar defaults `particlesAnim` to `'off'` and exposes a persistent `Wind Lines: Off / On` toggle.
4. **No secret leakage:** `WINDY_POINT_API_KEY` stays strictly in Node's `process.env`. Only domain-restricted `VITE_WINDY_MAP_API_KEY` is exposed to the browser when configured.
5. **Bounded in-memory caching:** Forecast (`5m`), geocode (`15m`), reverse geocode (`30m`), and radar (`5m`) caches are capped at 200 entries to prevent unbounded memory growth.

## Known Technical Debt

- `@google/genai` remains in `package.json` from the initial workspace template even though the application currently has no AI features.
- In-memory caches reset on server restart and are not shared across multiple replicas.
- Rate limiting is not yet implemented on `/api/*` endpoints for high-traffic public deployments.
