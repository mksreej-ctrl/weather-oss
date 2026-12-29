import type {
  CurrentConditionsData,
  DailyForecastPoint,
  HourlyForecastPoint,
  TempUnit,
  WeatherConditionId,
  WeatherForecastBundle,
  WindUnit,
} from '../types/weather';

const COMPASS_16 = [
  'N', 'NNE', 'NE', 'ENE',
  'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW',
  'W', 'WNW', 'NW', 'NNW',
] as const;

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function roundTo(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function kelvinToCelsius(k: number): number {
  return k - 273.15;
}

export function celsiusToFahrenheit(c: number): number {
  return (c * 9) / 5 + 32;
}

export function paToHpa(pa: number): number {
  return pa / 100;
}

export function metersToMm(m: number): number {
  return Math.max(0, m * 1000);
}

export function convertTemp(tempC: number, unit: TempUnit): number {
  return unit === 'F' ? celsiusToFahrenheit(tempC) : tempC;
}

export function convertWindSpeed(ms: number, unit: WindUnit): number {
  switch (unit) {
    case 'km/h':
      return ms * 3.6;
    case 'kt':
      return ms * 1.943844;
    case 'mph':
      return ms * 2.236936;
    case 'm/s':
    default:
      return ms;
  }
}

export function formatTemp(tempC: number | null | undefined, unit: TempUnit, includeSymbol = true): string {
  if (!isFiniteNumber(tempC)) return '—';
  const val = Math.round(convertTemp(tempC, unit));
  return includeSymbol ? `${val}°` : `${val}`;
}

export function formatWind(speedMs: number | null | undefined, unit: WindUnit): string {
  if (!isFiniteNumber(speedMs)) return '—';
  const val = convertWindSpeed(speedMs, unit);
  const rounded = unit === 'm/s' ? val.toFixed(1) : Math.round(val).toString();
  return `${rounded} ${unit}`;
}

export function formatPressure(hpa: number | null | undefined): string {
  if (!isFiniteNumber(hpa)) return '—';
  return `${Math.round(hpa)} hPa`;
}

export function formatPrecip(mm: number | null | undefined): string {
  if (!isFiniteNumber(mm)) return '—';
  if (mm === 0) return '0 mm';
  if (mm < 0.1) return '<0.1 mm';
  return `${mm.toFixed(1)} mm`;
}

export function formatVisibility(meters: number | null | undefined, unit: TempUnit): string {
  if (!isFiniteNumber(meters)) return 'N/A';
  if (unit === 'F') {
    const miles = meters / 1609.344;
    return `${miles >= 10 ? Math.round(miles) : miles.toFixed(1)} mi`;
  }
  const km = meters / 1000;
  return `${km >= 10 ? Math.round(km) : km.toFixed(1)} km`;
}

export function degreesToCardinal(deg: number | null | undefined): string {
  if (!isFiniteNumber(deg)) return '—';
  const normalized = ((deg % 360) + 360) % 360;
  const idx = Math.round(normalized / 22.5) % 16;
  return COMPASS_16[idx];
}

/**
 * Converts meteorological U (eastward) and V (northward) wind components (m/s)
 * into wind speed (m/s) and meteorological FROM direction (degrees, 0=N, 90=E).
 */
export function vectorToWind(u: number, v: number): { speedMs: number; dirDeg: number; cardinal: string } {
  const speedMs = Math.hypot(u, v);
  if (speedMs < 1e-6) {
    return { speedMs: 0, dirDeg: 0, cardinal: 'N' };
  }
  const dirDeg = ((Math.atan2(-u, -v) * 180) / Math.PI + 360) % 360;
  return {
    speedMs: roundTo(speedMs, 2),
    dirDeg: Math.round(dirDeg) % 360,
    cardinal: degreesToCardinal(dirDeg),
  };
}

/**
 * Magnus-Tetens dew point calculation (°C) used only when a model response omits dewpoint.
 */
export function calculateDewPoint(tempC: number, rhPct: number): number {
  const rh = Math.min(100, Math.max(1, rhPct));
  const a = 17.625;
  const b = 243.04;
  const alpha = Math.log(rh / 100) + (a * tempC) / (b + tempC);
  return roundTo((b * alpha) / (a - alpha), 1);
}

/**
 * Calculates apparent ("feels like") temperature in °C using NOAA Wind Chill
 * for cold windy conditions and Steadman/Rothfusz Heat Index for warm humid conditions.
 */
export function calculateFeelsLike(tempC: number, windMs: number | null, rhPct: number | null): number {
  const windKmh = isFiniteNumber(windMs) ? windMs * 3.6 : 0;
  if (tempC <= 10 && windKmh > 4.8) {
    const wc = 13.12 + 0.6215 * tempC - 11.37 * windKmh ** 0.16 + 0.3965 * tempC * windKmh ** 0.16;
    return roundTo(wc, 1);
  }
  if (tempC >= 27 && isFiniteNumber(rhPct) && rhPct >= 40) {
    const tF = celsiusToFahrenheit(tempC);
    const r = rhPct;
    const hiF =
      -42.379 +
      2.04901523 * tF +
      10.14333127 * r -
      0.22475541 * tF * r -
      0.00683783 * tF * tF -
      0.05481717 * r * r +
      0.00122874 * tF * tF * r +
      0.00085282 * tF * r * r -
      0.00000199 * tF * tF * r * r;
    return roundTo(((hiF - 32) * 5) / 9, 1);
  }
  return roundTo(tempC, 1);
}

/**
 * NOAA approximate sunrise and sunset calculation (UTC epoch ms).
 * Returns null for polar day / polar night conditions.
 */
export function calculateSunTimes(
  lat: number,
  lon: number,
  date: Date
): { sunriseTs: number | null; sunsetTs: number | null } {
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 0);
  const dayOfYear = Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - startOfYear) / 86_400_000);
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);

  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const latRad = (lat * Math.PI) / 180;
  const zenithRad = (90.833 * Math.PI) / 180;
  const cosHa = Math.cos(zenithRad) / (Math.cos(latRad) * Math.cos(decl)) - Math.tan(latRad) * Math.tan(decl);

  if (cosHa > 1 || cosHa < -1 || !Number.isFinite(cosHa)) {
    return { sunriseTs: null, sunsetTs: null };
  }

  const haDeg = (Math.acos(cosHa) * 180) / Math.PI;
  const sunriseMinUtc = 720 - 4 * (lon + haDeg) - eqTime;
  const sunsetMinUtc = 720 - 4 * (lon - haDeg) - eqTime;
  const baseUtc = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

  return {
    sunriseTs: Math.round(baseUtc + sunriseMinUtc * 60_000),
    sunsetTs: Math.round(baseUtc + sunsetMinUtc * 60_000),
  };
}

export function isTimestampDaylight(ts: number, sunriseTs: number | null, sunsetTs: number | null): boolean {
  if (sunriseTs === null || sunsetTs === null) return true;
  if (sunriseTs <= sunsetTs) {
    return ts >= sunriseTs && ts <= sunsetTs;
  }
  // When UTC sunrise wraps past midnight relative to UTC date
  return ts >= sunriseTs || ts <= sunsetTs;
}

export function mapWmoCodeToCondition(
  code: number | null | undefined,
  isDay: boolean
): { id: WeatherConditionId; label: string } {
  if (!isFiniteNumber(code)) {
    return { id: isDay ? 'partly-cloudy-day' : 'partly-cloudy-night', label: 'Variable' };
  }
  switch (code) {
    case 0:
      return { id: isDay ? 'clear-day' : 'clear-night', label: isDay ? 'Clear Sky' : 'Clear' };
    case 1:
      return { id: isDay ? 'partly-cloudy-day' : 'partly-cloudy-night', label: 'Mostly Clear' };
    case 2:
      return { id: isDay ? 'partly-cloudy-day' : 'partly-cloudy-night', label: 'Partly Cloudy' };
    case 3:
      return { id: 'cloudy', label: 'Overcast' };
    case 45:
    case 48:
      return { id: 'fog', label: code === 48 ? 'Rime Fog' : 'Fog' };
    case 51:
    case 53:
    case 55:
    case 56:
    case 57:
      return { id: 'drizzle', label: 'Drizzle' };
    case 61:
    case 80:
      return { id: 'rain', label: 'Light Rain' };
    case 63:
    case 81:
      return { id: 'rain', label: 'Rain' };
    case 65:
    case 66:
    case 67:
    case 82:
      return { id: 'heavy-rain', label: 'Heavy Rain' };
    case 71:
    case 73:
    case 75:
    case 77:
    case 85:
    case 86:
      return { id: 'snow', label: 'Snow' };
    case 95:
    case 96:
    case 99:
      return { id: 'thunderstorm', label: 'Thunderstorm' };
    default:
      return { id: 'cloudy', label: 'Cloudy' };
  }
}

export function deriveConditionFromParameters(
  precip3hMm: number | null,
  snow3hMm: number | null,
  convPrecip3hMm: number | null,
  cloudPct: number | null,
  windMs: number | null,
  isDay: boolean
): { id: WeatherConditionId; label: string } {
  const precip = isFiniteNumber(precip3hMm) ? precip3hMm : 0;
  const snow = isFiniteNumber(snow3hMm) ? snow3hMm : 0;
  const conv = isFiniteNumber(convPrecip3hMm) ? convPrecip3hMm : 0;
  const cloud = isFiniteNumber(cloudPct) ? cloudPct : 0;
  const wind = isFiniteNumber(windMs) ? windMs : 0;

  if (conv >= 4.0 && precip >= 4.5) return { id: 'thunderstorm', label: 'Thunderstorm' };
  if (snow >= 0.4) return { id: 'snow', label: snow >= 3 ? 'Heavy Snow' : 'Snow' };
  if (precip >= 6.0) return { id: 'heavy-rain', label: 'Heavy Rain' };
  if (precip >= 0.8) return { id: 'rain', label: 'Rain' };
  if (precip >= 0.15) return { id: 'drizzle', label: 'Light Drizzle' };
  if (wind >= 14.0) return { id: 'windy', label: 'Strong Wind' };
  if (cloud >= 80) return { id: 'cloudy', label: 'Overcast' };
  if (cloud >= 30) return { id: isDay ? 'partly-cloudy-day' : 'partly-cloudy-night', label: 'Partly Cloudy' };
  return { id: isDay ? 'clear-day' : 'clear-night', label: isDay ? 'Clear Sky' : 'Clear' };
}

/**
 * Parses coordinate strings such as:
 *   "37.7749, -122.4194"
 *   "49.809 -16.787"
 *   "37.7749° N, 122.4194° W"
 * Returns null if input is not a coordinate pair, or { error } if out of valid range.
 */
export function parseCoordinates(
  raw: string
): { lat: number; lon: number; error?: undefined } | { error: string; lat?: undefined; lon?: undefined } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Match signed decimals or DMS-lite with optional degree symbol and cardinal letters
  const pattern =
    /^([+-]?\d{1,3}(?:\.\d+)?)\s*°?\s*([NnSs])?\s*[,\s;]+\s*([+-]?\d{1,3}(?:\.\d+)?)\s*°?\s*([EeWw])?$/;
  const match = trimmed.match(pattern);
  if (!match) return null;

  let lat = Number.parseFloat(match[1]);
  const latDir = match[2]?.toUpperCase();
  let lon = Number.parseFloat(match[3]);
  const lonDir = match[4]?.toUpperCase();

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { error: 'Invalid numeric coordinates.' };
  }

  if (latDir === 'S') lat = -Math.abs(lat);
  if (latDir === 'N') lat = Math.abs(lat);
  if (lonDir === 'W') lon = -Math.abs(lon);
  if (lonDir === 'E') lon = Math.abs(lon);

  if (lat < -90 || lat > 90) {
    return { error: 'Latitude must be between -90° and 90°.' };
  }
  if (lon < -180 || lon > 180) {
    return { error: 'Longitude must be between -180° and 180°.' };
  }

  return { lat: roundTo(lat, 4), lon: roundTo(lon, 4) };
}

export function formatCoordPair(lat: number, lon: number): string {
  const latLabel = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}`;
  const lonLabel = `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;
  return `${latLabel}, ${lonLabel}`;
}

export function formatLocalTime(ts: number, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: timezone,
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toISOString().slice(11, 16);
  }
}

export function formatLocalHour(ts: number, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      hour12: false,
      timeZone: timezone,
    }).format(new Date(ts)) + ':00';
  } catch {
    return new Date(ts).toISOString().slice(11, 13) + ':00';
  }
}

export function formatLocalDateKey(ts: number, timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: timezone,
    }).formatToParts(new Date(ts));
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback below
  }
  return new Date(ts).toISOString().slice(0, 10);
}

export function formatDayLabel(dateKey: string, index: number): { dayName: string; shortDate: string } {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
  const shortDate = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
  if (index === 0) return { dayName: 'Today', shortDate };
  const dayName = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(dt);
  return { dayName, shortDate };
}

function getArrayNumber(raw: Record<string, unknown>, key: string, idx: number): number | null {
  const arr = raw[key];
  if (!Array.isArray(arr)) return null;
  const val = arr[idx];
  return isFiniteNumber(val) ? val : null;
}

function averageValid(values: Array<number | null>): number | null {
  const valid = values.filter(isFiniteNumber);
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

function computeCompositeCloudCover(l: number | null, m: number | null, h: number | null): number | null {
  const present = [l, m, h].filter(isFiniteNumber);
  if (present.length === 0) return null;
  // Maximum-random overlap approximation across low/mid/high cloud decks
  const clearFrac = present.reduce((acc, pct) => acc * (1 - Math.min(100, Math.max(0, pct)) / 100), 1);
  return Math.round((1 - clearFrac) * 100);
}

function localDateNoonUtc(ts: number, timezone: string): Date {
  const dateKey = formatLocalDateKey(ts, timezone);
  const [y, m, d] = dateKey.split('-').map(Number);
  if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  }
  return new Date(ts);
}

/**
 * Validates and normalizes a raw response from the official Windy Point Forecast API v2
 * (POST https://api.windy.com/api/point-forecast/v2).
 */
export function parseWindyPointResponse(
  raw: Record<string, unknown>,
  lat: number,
  lon: number,
  model: string,
  modelLabel: string,
  timezone = 'UTC'
): WeatherForecastBundle {
  const tsArray = raw.ts;
  if (!Array.isArray(tsArray) || tsArray.length === 0) {
    throw new Error('Windy Point Forecast response missing valid timestamp array (ts).');
  }

  const nowMs = Date.now();
  const hourly: HourlyForecastPoint[] = [];

  for (let i = 0; i < tsArray.length; i += 1) {
    const ts = tsArray[i];
    if (!isFiniteNumber(ts)) continue;

    const tempK = getArrayNumber(raw, 'temp-surface', i);
    const dewK = getArrayNumber(raw, 'dewpoint-surface', i);
    const u = getArrayNumber(raw, 'wind_u-surface', i);
    const v = getArrayNumber(raw, 'wind_v-surface', i);
    const gust = getArrayNumber(raw, 'gust-surface', i);
    const rhRaw = getArrayNumber(raw, 'rh-surface', i);
    const pressurePa = getArrayNumber(raw, 'pressure-surface', i);
    const precipM = getArrayNumber(raw, 'past3hprecip-surface', i);
    const convM = getArrayNumber(raw, 'past3hconvprecip-surface', i);
    const snowM = getArrayNumber(raw, 'past3hsnowprecip-surface', i);
    const lClouds = getArrayNumber(raw, 'lclouds-surface', i);
    const mClouds = getArrayNumber(raw, 'mclouds-surface', i);
    const hClouds = getArrayNumber(raw, 'hclouds-surface', i);

    const tempC = tempK !== null ? roundTo(kelvinToCelsius(tempK), 1) : null;
    const rhPct = rhRaw !== null ? Math.round(Math.min(100, Math.max(0, rhRaw))) : null;
    const rawDewPointC =
      dewK !== null
        ? roundTo(kelvinToCelsius(dewK), 1)
        : tempC !== null && rhPct !== null
          ? calculateDewPoint(tempC, rhPct)
          : null;
    const dewPointC =
      rawDewPointC !== null && tempC !== null
        ? Math.min(tempC, rawDewPointC)
        : rawDewPointC;

    const wind = u !== null && v !== null ? vectorToWind(u, v) : null;
    const windSpeedMs = wind ? wind.speedMs : null;
    const windDirDeg = wind ? wind.dirDeg : null;
    const windGustMs = gust !== null ? roundTo(Math.max(0, gust), 2) : null;
    const pressureHpa = pressurePa !== null ? roundTo(paToHpa(pressurePa), 1) : null;
    const precipMm = precipM !== null ? roundTo(metersToMm(precipM), 2) : null;
    const convMm = convM !== null ? roundTo(metersToMm(convM), 2) : null;
    const snowMm = snowM !== null ? roundTo(metersToMm(snowM), 2) : null;
    const cloudPct = computeCompositeCloudCover(lClouds, mClouds, hClouds);
    const feelsLikeC = tempC !== null ? calculateFeelsLike(tempC, windSpeedMs, rhPct) : null;

    const sun = calculateSunTimes(lat, lon, localDateNoonUtc(ts, timezone));
    const isDay = isTimestampDaylight(ts, sun.sunriseTs, sun.sunsetTs);
    const cond = deriveConditionFromParameters(precipMm, snowMm, convMm, cloudPct, windSpeedMs, isDay);

    hourly.push({
      ts,
      tempC,
      feelsLikeC,
      dewPointC,
      rhPct,
      windSpeedMs,
      windGustMs,
      windDirDeg,
      pressureHpa,
      precipMm,
      precipProbPct: null, // Windy Point Forecast v2 does not expose PoP
      cloudPct,
      visibilityM: null, // Windy surface v2 standard set does not expose visibility
      condition: cond.id,
      conditionLabel: cond.label,
      isDay,
    });
  }

  if (hourly.length === 0) {
    throw new Error('Windy Point Forecast returned no valid forecast intervals.');
  }

  // Group into daily forecast summaries (up to 7 days)
  const dayBuckets = new Map<string, HourlyForecastPoint[]>();
  for (const pt of hourly) {
    const key = formatLocalDateKey(pt.ts, timezone);
    const bucket = dayBuckets.get(key);
    if (bucket) bucket.push(pt);
    else dayBuckets.set(key, [pt]);
  }

  const daily: DailyForecastPoint[] = Array.from(dayBuckets.entries())
    .slice(0, 7)
    .map(([dateKey, pts]) => {
      const temps = pts.map((p) => p.tempC).filter(isFiniteNumber);
      const winds = pts.map((p) => p.windSpeedMs).filter(isFiniteNumber);
      const precips = pts.map((p) => p.precipMm).filter(isFiniteNumber);
      const pressureAvg = averageValid(pts.map((p) => p.pressureHpa));
      const rhAvg = averageValid(pts.map((p) => p.rhPct));
      const cloudAvg = averageValid(pts.map((p) => p.cloudPct));
      const precipSum = precips.length > 0 ? roundTo(precips.reduce((a, b) => a + b, 0), 1) : null;
      const windMax = winds.length > 0 ? roundTo(Math.max(...winds), 1) : null;

      const midday = pts.reduce((best, cur) =>
        Math.abs(new Date(cur.ts).getUTCHours() - 12) < Math.abs(new Date(best.ts).getUTCHours() - 12) ? cur : best
      );
      const [y, m, d] = dateKey.split('-').map(Number);
      const dayRef =
        Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)
          ? new Date(Date.UTC(y, m - 1, d, 12, 0, 0))
          : new Date(midday.ts);
      const sun = calculateSunTimes(lat, lon, dayRef);
      const cond = deriveConditionFromParameters(precipSum, null, null, cloudAvg, windMax, true);

      return {
        dateKey,
        ts: midday.ts,
        tempMinC: temps.length > 0 ? roundTo(Math.min(...temps), 1) : null,
        tempMaxC: temps.length > 0 ? roundTo(Math.max(...temps), 1) : null,
        precipSumMm: precipSum,
        precipProbMaxPct: null,
        windMaxMs: windMax,
        windDirDeg: midday.windDirDeg,
        pressureAvgHpa: pressureAvg !== null ? roundTo(pressureAvg, 1) : null,
        rhAvgPct: rhAvg !== null ? Math.round(rhAvg) : null,
        cloudAvgPct: cloudAvg !== null ? Math.round(cloudAvg) : null,
        sunriseTs: sun.sunriseTs,
        sunsetTs: sun.sunsetTs,
        condition: cond.id,
        conditionLabel: cond.label,
      };
    });

  // Select closest timestamp to current time for current conditions
  const currentPt = hourly.reduce((best, cur) =>
    Math.abs(cur.ts - nowMs) < Math.abs(best.ts - nowMs) ? cur : best
  );
  const today = daily[0];
  const sunToday = calculateSunTimes(lat, lon, localDateNoonUtc(currentPt.ts, timezone));

  const current: CurrentConditionsData = {
    ts: currentPt.ts,
    tempC: currentPt.tempC,
    feelsLikeC: currentPt.feelsLikeC,
    dewPointC: currentPt.dewPointC,
    rhPct: currentPt.rhPct,
    windSpeedMs: currentPt.windSpeedMs,
    windGustMs: currentPt.windGustMs,
    windDirDeg: currentPt.windDirDeg,
    pressureHpa: currentPt.pressureHpa,
    precipMm: currentPt.precipMm,
    cloudPct: currentPt.cloudPct,
    visibilityM: currentPt.visibilityM,
    condition: currentPt.condition,
    conditionLabel: currentPt.conditionLabel,
    isDay: currentPt.isDay,
    todayHighC: today?.tempMaxC ?? null,
    todayLowC: today?.tempMinC ?? null,
    sunriseTs: sunToday.sunriseTs,
    sunsetTs: sunToday.sunsetTs,
  };

  return {
    provider: 'windy-point-v2',
    providerLabel: 'Windy Point Forecast API v2',
    model,
    modelLabel,
    lat,
    lon,
    timezone,
    utcOffsetSeconds: 0,
    fetchedAt: nowMs,
    windyPointConfigured: true,
    warning: null,
    current,
    hourly: hourly.filter((p) => p.ts >= currentPt.ts - 3_600_000).slice(0, 48),
    daily,
  };
}

/**
 * Validates and normalizes a live Open-Meteo NWP API response into the shared WeatherForecastBundle schema.
 */
export function parseOpenMeteoResponse(
  raw: Record<string, unknown>,
  lat: number,
  lon: number,
  model: string,
  modelLabel: string,
  windyPointConfigured: boolean,
  warning?: string | null
): WeatherForecastBundle {
  const timezone = typeof raw.timezone === 'string' && raw.timezone ? raw.timezone : 'UTC';
  const utcOffsetSeconds = isFiniteNumber(raw.utc_offset_seconds) ? raw.utc_offset_seconds : 0;

  const cur = (raw.current ?? {}) as Record<string, unknown>;
  const hr = (raw.hourly ?? {}) as Record<string, unknown>;
  const dy = (raw.daily ?? {}) as Record<string, unknown>;

  const hrTimes = Array.isArray(hr.time) ? hr.time : [];
  if (hrTimes.length === 0) {
    throw new Error('Forecast response did not include hourly timestamps.');
  }

  const nowMs = Date.now();
  const hourly: HourlyForecastPoint[] = [];

  for (let i = 0; i < hrTimes.length; i += 1) {
    const tVal = hrTimes[i];
    if (!isFiniteNumber(tVal)) continue;
    const ts = tVal * 1000;

    const tempC = getArrayNumber(hr, 'temperature_2m', i);
    const feelsLikeC = getArrayNumber(hr, 'apparent_temperature', i);
    const dewPointC = getArrayNumber(hr, 'dew_point_2m', i);
    const rhPct = getArrayNumber(hr, 'relative_humidity_2m', i);
    const windSpeedMs = getArrayNumber(hr, 'wind_speed_10m', i);
    const windGustMs = getArrayNumber(hr, 'wind_gusts_10m', i);
    const windDirDeg = getArrayNumber(hr, 'wind_direction_10m', i);
    const pressureHpa = getArrayNumber(hr, 'pressure_msl', i);
    const precipMm = getArrayNumber(hr, 'precipitation', i);
    const precipProbPct = getArrayNumber(hr, 'precipitation_probability', i);
    const cloudPct = getArrayNumber(hr, 'cloud_cover', i);
    const visibilityM = getArrayNumber(hr, 'visibility', i);
    const wmoCode = getArrayNumber(hr, 'weather_code', i);
    const isDayNum = getArrayNumber(hr, 'is_day', i);
    const isDay = isDayNum === null ? true : isDayNum === 1;
    const cond = mapWmoCodeToCondition(wmoCode, isDay);

    hourly.push({
      ts,
      tempC: tempC !== null ? roundTo(tempC, 1) : null,
      feelsLikeC: feelsLikeC !== null ? roundTo(feelsLikeC, 1) : null,
      dewPointC: dewPointC !== null ? roundTo(dewPointC, 1) : null,
      rhPct: rhPct !== null ? Math.round(rhPct) : null,
      windSpeedMs: windSpeedMs !== null ? roundTo(windSpeedMs, 2) : null,
      windGustMs: windGustMs !== null ? roundTo(windGustMs, 2) : null,
      windDirDeg: windDirDeg !== null ? Math.round(windDirDeg) : null,
      pressureHpa: pressureHpa !== null ? roundTo(pressureHpa, 1) : null,
      precipMm: precipMm !== null ? roundTo(precipMm, 2) : null,
      precipProbPct: precipProbPct !== null ? Math.round(precipProbPct) : null,
      cloudPct: cloudPct !== null ? Math.round(cloudPct) : null,
      visibilityM: visibilityM !== null ? Math.round(visibilityM) : null,
      condition: cond.id,
      conditionLabel: cond.label,
      isDay,
    });
  }

  const dyTimes = Array.isArray(dy.time) ? dy.time : [];
  const daily: DailyForecastPoint[] = [];

  for (let i = 0; i < Math.min(dyTimes.length, 7); i += 1) {
    const tVal = dyTimes[i];
    if (!isFiniteNumber(tVal)) continue;
    const ts = tVal * 1000;
    const dateKey = formatLocalDateKey(ts + 43_200_000, timezone);
    const wmoCode = getArrayNumber(dy, 'weather_code', i);
    const cond = mapWmoCodeToCondition(wmoCode, true);
    const sr = getArrayNumber(dy, 'sunrise', i);
    const ss = getArrayNumber(dy, 'sunset', i);

    const dayHours = hourly.filter((h) => formatLocalDateKey(h.ts, timezone) === dateKey);
    const pressureAvg = averageValid(dayHours.map((h) => h.pressureHpa));
    const rhAvg = averageValid(dayHours.map((h) => h.rhPct));
    const cloudAvg = averageValid(dayHours.map((h) => h.cloudPct));

    daily.push({
      dateKey,
      ts,
      tempMinC: getArrayNumber(dy, 'temperature_2m_min', i),
      tempMaxC: getArrayNumber(dy, 'temperature_2m_max', i),
      precipSumMm: getArrayNumber(dy, 'precipitation_sum', i),
      precipProbMaxPct: getArrayNumber(dy, 'precipitation_probability_max', i),
      windMaxMs: getArrayNumber(dy, 'wind_speed_10m_max', i),
      windDirDeg: getArrayNumber(dy, 'wind_direction_10m_dominant', i),
      pressureAvgHpa: pressureAvg !== null ? roundTo(pressureAvg, 1) : null,
      rhAvgPct: rhAvg !== null ? Math.round(rhAvg) : null,
      cloudAvgPct: cloudAvg !== null ? Math.round(cloudAvg) : null,
      sunriseTs: sr !== null ? sr * 1000 : null,
      sunsetTs: ss !== null ? ss * 1000 : null,
      condition: cond.id,
      conditionLabel: cond.label,
    });
  }

  const curTime = isFiniteNumber(cur.time) ? cur.time * 1000 : nowMs;
  const curIsDay = isFiniteNumber(cur.is_day) ? cur.is_day === 1 : true;
  const curCond = mapWmoCodeToCondition(isFiniteNumber(cur.weather_code) ? cur.weather_code : null, curIsDay);
  const curTempC = isFiniteNumber(cur.temperature_2m) ? roundTo(cur.temperature_2m, 1) : null;
  const curRh = isFiniteNumber(cur.relative_humidity_2m) ? Math.round(cur.relative_humidity_2m) : null;
  const curVisibilityM = (() => {
    const nearest = hourly.reduce((best, h) =>
      Math.abs(h.ts - curTime) < Math.abs(best.ts - curTime) ? h : best
    );
    return nearest?.visibilityM ?? null;
  })();

  const current: CurrentConditionsData = {
    ts: curTime,
    tempC: curTempC,
    feelsLikeC: isFiniteNumber(cur.apparent_temperature) ? roundTo(cur.apparent_temperature, 1) : null,
    dewPointC: isFiniteNumber(cur.dew_point_2m)
      ? roundTo(cur.dew_point_2m, 1)
      : curTempC !== null && curRh !== null
        ? calculateDewPoint(curTempC, curRh)
        : null,
    rhPct: curRh,
    windSpeedMs: isFiniteNumber(cur.wind_speed_10m) ? roundTo(cur.wind_speed_10m, 2) : null,
    windGustMs: isFiniteNumber(cur.wind_gusts_10m) ? roundTo(cur.wind_gusts_10m, 2) : null,
    windDirDeg: isFiniteNumber(cur.wind_direction_10m) ? Math.round(cur.wind_direction_10m) : null,
    pressureHpa: isFiniteNumber(cur.pressure_msl) ? roundTo(cur.pressure_msl, 1) : null,
    precipMm: isFiniteNumber(cur.precipitation) ? roundTo(cur.precipitation, 2) : null,
    cloudPct: isFiniteNumber(cur.cloud_cover) ? Math.round(cur.cloud_cover) : null,
    visibilityM: curVisibilityM,
    condition: curCond.id,
    conditionLabel: curCond.label,
    isDay: curIsDay,
    todayHighC: daily[0]?.tempMaxC ?? null,
    todayLowC: daily[0]?.tempMinC ?? null,
    sunriseTs: daily[0]?.sunriseTs ?? null,
    sunsetTs: daily[0]?.sunsetTs ?? null,
  };

  // Start hourly timeline from the current hour forward (next 48 hours)
  const startIdx = Math.max(
    0,
    hourly.findIndex((h) => h.ts >= curTime - 1_800_000)
  );

  return {
    provider: 'open-meteo',
    providerLabel: `Open-Meteo Live (${modelLabel})`,
    model,
    modelLabel,
    lat,
    lon,
    timezone,
    utcOffsetSeconds,
    fetchedAt: nowMs,
    windyPointConfigured,
    warning: warning ?? null,
    current,
    hourly: hourly.slice(startIdx, startIdx + 48),
    daily,
  };
}
