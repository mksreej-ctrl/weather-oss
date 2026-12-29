# Isobar Weather (`weather-oss`)

An open-source meteorological web dashboard built with **React 19**, **TypeScript**, **Tailwind CSS v4**, and **Express**, integrating live **Windy APIs**, **Open-Meteo NWP models**, and **RainViewer** precipitation radar.

No fabricated live weather readings are ever used: when optional Windy API keys are omitted, the server transparently uses live Open-Meteo numerical weather prediction feeds and renders unavailable parameters as `—` or `N/A`.

## Features

- **Current Conditions & Diagnostics:** Temperature, feels-like (NOAA wind chill / Rothfusz heat index), dew point, relative humidity, sea-level pressure, wind speed/gusts with compass rose, cloud cover, visibility (when provided by the model), and solar cycle arc.
- **Interactive Global Weather Map:**
  - **Windy Layers Mode:** Uses the official Windy Map Forecast SDK when `VITE_WINDY_MAP_API_KEY` is configured—defaulting animated wind particles **off** with a persistent `Wind Lines: Off / On` toggle to prevent white canvas trail washout on affected browsers/GPUs. Falls back cleanly to the official Windy v41 embed when no map key is provided.
  - **Radar & Picker Mode:** Leaflet map with keyless Esri World Dark Gray tiles and animated RainViewer precipitation radar + nowcast timeline. Clicking any point fetches live weather for those coordinates.
- **Hourly Forecast & Charts:** Horizontally scrollable hourly strip paired with Recharts curves for **Temp & Rain**, **Wind & Gusts**, and **Pressure & RH**.
- **7-Day Forecast:** Expandable daily rows showing min/max range bars, dominant wind, precipitation, average pressure/humidity, and sunrise/sunset.
- **Global Search & Coordinates:** Debounced city search via Open-Meteo Geocoding, direct coordinate parsing (`37.7749, -122.4194` or `49.809° N, 16.787° E`), browser geolocation, and quick-switch global reference stations.
- **Unit & Model Controls:** Switch between `ECMWF IFS`, `NOAA GFS`, and `DWD ICON`, plus `°C / °F` and `km/h`, `m/s`, `kt`, `mph` (persisted in `localStorage`).

## Architecture

```text
React 19 + Vite SPA (src/)
   ├── /api/health            ──► Liveness check
   ├── /api/config            ──► Runtime flags + supported models (never leaks WINDY_POINT_API_KEY)
   ├── /api/forecast          ──► Windy Point Forecast API v2 OR Open-Meteo live NWP
   ├── /api/geocode           ──► Open-Meteo Geocoding proxy
   ├── /api/reverse-geocode   ──► OpenStreetMap Nominatim proxy
   └── /api/radar             ──► RainViewer public radar timeline proxy
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/API.md](docs/API.md) for full details.

## Quick Start

### Prerequisites

- **Node.js 22+** (required for `node server.ts` and `node:test`)
- **npm 10+**

### Installation

```bash
git clone https://github.com/mksreej-ctrl/weather-oss.git
cd weather-oss
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:3000`. The application works immediately without any API keys.

### Production Build & Run

```bash
npm run build
NODE_ENV=production node server.ts
```

## Configuration

Copy `.env.example` to `.env` and configure any optional keys:

| Variable | Scope | Required | Purpose |
| --- | --- | --- | --- |
| `WINDY_POINT_API_KEY` | Server only | Optional | Private key for Windy Point Forecast API v2. Never prefix with `VITE_`. |
| `VITE_WINDY_MAP_API_KEY` | Browser | Optional | Domain-restricted public key for the Windy Map Forecast SDK (`libBoot.js`). |
| `PORT` | Server only | Optional | HTTP port for Express (defaults to `3000`). |

> **Note:** On standard Windy Point Forecast tiers, `ECMWF` is restricted to paid plans. When `WINDY_POINT_API_KEY` is configured and `ECMWF` is requested, the server transparently queries `gfs`, labels the forecast `NOAA GFS`, and returns an explanatory notice.

## API Usage Examples

```bash
# Health check
curl http://localhost:3000/api/health

# Check configured providers (safe public response)
curl http://localhost:3000/api/config

# Fetch forecast for San Francisco using ECMWF model
curl "http://localhost:3000/api/forecast?lat=37.7749&lon=-122.4194&model=ecmwf"

# Search cities
curl "http://localhost:3000/api/geocode?q=Tokyo"
```

## Development & Testing

| Script | Description |
| --- | --- |
| `npm run dev` | Start Express + Vite dev server on port 3000 |
| `npm run lint` | Run TypeScript typechecking (`tsc --noEmit`) |
| `npm test` | Run unit tests (`src/utils/weatherMath.test.ts`) |
| `npm run test:integration` | Run offline Express API integration tests (`server.test.ts`) |
| `npm run build` | Build frontend production bundle to `dist/` |
| `npm run check` | Run lint, unit tests, integration tests, and build sequentially |

## Known Limitations

- In-memory caches reset when the server restarts and are not shared across replicas.
- Per-IP rate limiting is not yet implemented on `/api/*` endpoints.
- Windy Point Forecast v2 surface parameters do not include precipitation probability (`PoP`) or visibility; those fields display as `—` / `N/A` in Windy v2 mode.
- The interactive Windy v41 embed fallback cannot disable animated wind particles via URL parameters; use `VITE_WINDY_MAP_API_KEY` (SDK mode) to control the `Wind Lines: Off / On` toggle.
- See [docs/ROADMAP.md](docs/ROADMAP.md) for current gaps and beginner-friendly tasks.

## Contributing & Community

- [Contributing Guide](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security Policy](SECURITY.md)
- [Changelog](CHANGELOG.md)
- [Roadmap](docs/ROADMAP.md)
- [Recommended Issue Labels](.github/LABELS.md)

## License & Third-Party Attribution

The source code in this repository is licensed under the **MIT License** — see [LICENSE](LICENSE).

The MIT License applies **only** to this repository's source code. External meteorological data, SDKs, and map tiles remain subject to their respective providers' terms and attribution requirements:

- **Windy.com** — Map Forecast API & Point Forecast API v2 (`https://api.windy.com/`)
- **Open-Meteo** — Numerical weather prediction & geocoding APIs (`https://open-meteo.com/`)
- **RainViewer** — Precipitation radar tile timeline (`https://www.rainviewer.com/`)
- **Esri** — World Dark Gray Base & Reference basemap tiles
- **OpenStreetMap / Nominatim** — Reverse geocoding (`https://www.openstreetmap.org/copyright`)
