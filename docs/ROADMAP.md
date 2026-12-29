# Roadmap

This roadmap tracks concrete, realistic improvements derived directly from the current `weather-oss` codebase (`0.1.0`). Timelines are intentionally omitted because work depends on maintainer and contributor availability.

## Near-Term Engineering Improvements

- **Remove unused template dependency:** Audit and remove `@google/genai` from `package.json` if no AI functionality is planned, reducing install size and supply-chain surface.
- **Add per-IP rate limiting:** Protect `/api/forecast`, `/api/geocode`, and `/api/reverse-geocode` with configurable rate limits for self-hosted public instances.
- **Expand integration tests:** Add mocked `fetch` tests covering Windy Point v2 fallback, `ECMWF -> NOAA GFS` model-label substitution notice, and Open-Meteo Best Match retry paths.
- **Frontend component testing:** Add lightweight React rendering/accessibility tests for `CurrentConditions`, `DailyForecast`, and `LocationSearchModal`.
- **Keyboard & ARIA polish:** Add full arrow-key navigation inside the `LocationSearchModal` results list and focus trapping inside open modals.

## Feature Enhancements

- **Favorite / pinned stations:** Allow users to pin multiple custom cities in `localStorage` alongside the default reference stations.
- **Shareable URL coordinates:** Sync active `?lat=...&lon=...&model=...` query parameters so forecast views can be bookmarked and shared cleanly.
- **Custom radar tile error recovery:** Display an inline retry button when RainViewer radar frames fail to load or time out.
- **Configurable cache TTL & Docker support:** Provide a minimal `Dockerfile` and optional `CACHE_TTL_MS` environment settings for self-hosters.

## Genuine `good first issue` Candidates

These tasks already exist in the current repository and are well suited for first-time contributors:

1. Add unit tests for `formatTemp`, `formatWind`, `formatVisibility`, and `deriveConditionFromParameters` in `src/utils/weatherMath.test.ts`.
2. Add keyboard focus trapping and `Escape` restoration to the trigger button in `LocationSearchModal.tsx` and `DataSourceModal.tsx`.
3. Add a `Retry` button to the radar error banner in `src/components/WeatherMap.tsx`.
4. Add `lat`/`lon` URL query-string hydration in `src/App.tsx` so shared links open the requested location directly.
5. Add a `Dockerfile` (Node 22 slim) and document container deployment in `README.md`.
