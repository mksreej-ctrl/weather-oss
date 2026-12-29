# API Reference

All backend endpoints are served by the Express application in `server.ts` under `/api/*`. Responses are JSON. Upstream requests are restricted to fixed HTTPS allowlisted origins with timeouts and short-lived in-memory caching.

## Endpoints

### `GET /api/health`

Lightweight liveness probe.

**Response `200 OK`**
```json
{ "status": "ok" }
```

---

### `GET /api/config`

Returns public runtime capability flags and supported numerical weather prediction (NWP) models. Never exposes the private `WINDY_POINT_API_KEY`.

**Response `200 OK`**
```json
{
  "windyPointConfigured": false,
  "windyMapKeyConfigured": false,
  "windyMapKey": null,
  "supportedModels": [
    {
      "id": "ecmwf",
      "label": "ECMWF IFS",
      "providerNote": "Global 0.25° ECMWF numerical weather prediction"
    },
    {
      "id": "gfs",
      "label": "NOAA GFS",
      "providerNote": "NOAA Global Forecast System"
    },
    {
      "id": "icon",
      "label": "DWD ICON",
      "providerNote": "German Weather Service global ICON model"
    }
  ]
}
```

> **Note on `windyMapKey`:** `VITE_WINDY_MAP_API_KEY` is a public browser-side key required by Windy's Map Forecast SDK (`libBoot.js`). Always restrict it to your allowed domain(s) in the Windy developer portal.

---

### `GET /api/forecast`

Fetches live weather forecast data for a geographic coordinate and normalizes it into `WeatherForecastBundle` (`src/types/weather.ts`).

**Query Parameters**
| Parameter | Required | Type | Validation |
| --- | --- | --- | --- |
| `lat` | Yes | number | `-90` to `90` |
| `lon` | Yes | number | `-180` to `180` |
| `model` | No | string | `ecmwf` (default), `gfs`, or `icon` |

**Behavior**
- When `WINDY_POINT_API_KEY` is set on the server, queries `https://api.windy.com/api/point-forecast/v2` and resolves local timezone via Open-Meteo metadata (defaulting to `UTC` if unavailable).
  - If `model=ecmwf` on a tier where `windyModel` maps to `gfs`, `modelLabel` is truthfully reported as `NOAA GFS` and a `warning` field explains the substitution.
  - Dew point values are clamped to `<= tempC` when upstream returns physically inconsistent pairs.
  - Fields not exposed by Windy Point Forecast v2 (`precipProbPct`, `visibilityM`) are returned as `null`, never fabricated.
- When `WINDY_POINT_API_KEY` is not set, queries Open-Meteo live NWP endpoints (`ecmwf_ifs025`, `gfs_seamless`, `icon_seamless`). If a model fails for a coordinate, retries Open-Meteo default best-match and includes a transparent `warning`.
- Results are cached in memory for 5 minutes keyed by rounded coordinate (`0.01°`), model, and active provider.

**Error Responses**
- `400 Bad Request` — `{ "error": "INVALID_COORDINATES" | "UNSUPPORTED_MODEL", "message": "..." }`
- `401 Unauthorized` — `{ "error": "INVALID_API_KEY", "message": "..." }`
- `502 Bad Gateway` — `{ "error": "WINDY_API_ERROR" | "FORECAST_UNAVAILABLE" | "NETWORK_ERROR", "message": "..." }`
- `504 Gateway Timeout` — `{ "error": "TIMEOUT", "message": "..." }`

---

### `GET /api/geocode`

Proxies city/place search to Open-Meteo Geocoding API (`15` minute in-memory cache).

**Query Parameters**
| Parameter | Required | Validation |
| --- | --- | --- |
| `q` | Yes | Trimmed string length `2` to `80` characters |

**Error Responses**
- `400 Bad Request` — `{ "error": "INVALID_QUERY", "message": "..." }`
- `502 Bad Gateway` — `{ "error": "GEOCODE_ERROR" | "GEOCODE_NETWORK_ERROR", "message": "..." }`

---

### `GET /api/reverse-geocode`

Resolves a latitude/longitude pair to a human-readable place name via OpenStreetMap Nominatim (`30` minute cache). Falls back gracefully to formatted coordinates if Nominatim is unreachable or returns open ocean.

**Query Parameters**
| Parameter | Required | Validation |
| --- | --- | --- |
| `lat` | Yes | `-90` to `90` |
| `lon` | Yes | `-180` to `180` |

**Error Responses**
- `400 Bad Request` — `{ "error": "INVALID_COORDINATES", "message": "..." }`

---

### `GET /api/radar`

Returns the latest RainViewer precipitation radar frame timeline (`host`, `generated`, `past`, `nowcast`) cached for 5 minutes.

**Error Responses**
- `502 Bad Gateway` — `{ "error": "RADAR_ERROR" | "RADAR_NETWORK_ERROR", "message": "..." }`
