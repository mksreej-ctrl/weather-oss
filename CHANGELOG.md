# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Planned
- See [docs/ROADMAP.md](docs/ROADMAP.md) for upcoming work.

## [0.1.0] - 2026-12-28

Initial documented open-source release baseline. No prior published tags existed in the workspace history.

### Added
- Express + Vite + React 19 + TypeScript full-stack weather dashboard (`Isobar Weather`).
- Server-side proxy endpoints: `/api/health`, `/api/config`, `/api/forecast`, `/api/geocode`, `/api/reverse-geocode`, and `/api/radar`.
- Dual forecast data pipeline supporting Windy Point Forecast API v2 (when `WINDY_POINT_API_KEY` is configured) with transparent fallback to live Open-Meteo NWP models (`ecmwf_ifs025`, `gfs_seamless`, `icon_seamless`).
- Interactive global weather map with Windy Map Forecast SDK mode (defaulting animated wind particles off with a persistent `Wind Lines: Off/On` toggle), Windy v41 embed fallback, and Leaflet + Esri Dark Gray + RainViewer radar/picker mode.
- Hourly forecast timeline with Recharts visualizations (`Temp & Rain`, `Wind & Gusts`, `Pressure & RH`) and expandable 7-day forecast rows.
- Unit tests (`src/utils/weatherMath.test.ts`) and offline Express API integration tests (`server.test.ts`) using Node's built-in test runner (`node:test`).
- GitHub Actions CI workflow (`.github/workflows/ci.yml`), issue/PR templates, governance docs, API docs, architecture docs, and roadmap.
- MIT `LICENSE` covering repository source code.

### Security
- Kept `WINDY_POINT_API_KEY` strictly server-side with explicit integration test coverage verifying `/api/config` never leaks it.
- Added baseline HTTP headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) and disabled `X-Powered-By`.
- Enforced allowlisted upstream HTTPS origins, request timeouts, and parameter validation on all server routes.

### Fixed
- Guarded dew point clamping (`dewPointC <= tempC`) for physically inconsistent upstream readings.
- Reported actual queried model (`NOAA GFS`) with an explicit notice when `ECMWF` is selected on standard Windy Point tiers.
- Fixed `embed.windy.com` missing `detailLat`/`detailLon` picker error (`Invalid LatLng object: (NaN, NaN)`).
- Restored explicit `.ts` imports and lazy dev Vite loading in `server.ts` so `NODE_ENV=production node server.ts` boots cleanly on Node 22+.
