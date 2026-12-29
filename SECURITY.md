# Security Policy

## Supported Versions

This project is actively maintained on the default branch (`0.1.x`).

| Version | Supported |
| ------- | --------- |
| `0.1.x` | Yes       |
| `< 0.1` | No        |

## Reporting a Vulnerability

If you discover a security vulnerability in `weather-oss`, please **do not** open a public GitHub issue.

Instead, report it privately using GitHub Security Advisories on this repository:

- `https://github.com/mksreej-ctrl/weather-oss/security/advisories/new`

If private vulnerability reporting is not yet enabled on the repository, open a minimal issue asking the maintainer (`@mksreej-ctrl`) for a private contact channel **without** including exploit details, secrets, or proof-of-concept payloads.

Please include in a private report:
- Description of the vulnerability and affected file/endpoint
- Steps to reproduce or minimal proof of concept
- Potential impact and any suggested remediation

## Security Model & Boundaries

- **Server-side secret (`WINDY_POINT_API_KEY`)**: Read exclusively by `server.ts` from `process.env`. Never prefixed with `VITE_`, never returned by `/api/config`, and never logged in error messages.
- **Browser map key (`VITE_WINDY_MAP_API_KEY`)**: Public client-side key intended for the Windy Map Forecast SDK. Always configure domain restrictions in the Windy developer portal before deploying publicly.
- **Outbound requests (SSRF prevention)**: `server.ts` proxies only to fixed, allowlisted HTTPS meteorological origins (`api.windy.com`, `api.open-meteo.com`, `geocoding-api.open-meteo.com`, `nominatim.openstreetmap.org`, `api.rainviewer.com`) with strict request timeouts.
- **Input validation**: Coordinates, model identifiers, and geocoding query lengths are validated before upstream requests are constructed.
- **HTTP headers**: Express disables `X-Powered-By` and sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: geolocation=(self)`.
- **Out of scope**: Rate limits or availability issues on third-party upstream providers (Windy.com, Open-Meteo, RainViewer, Esri, OpenStreetMap Nominatim).
