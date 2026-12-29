import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDewPoint,
  calculateFeelsLike,
  calculateSunTimes,
  celsiusToFahrenheit,
  convertWindSpeed,
  degreesToCardinal,
  formatCoordPair,
  kelvinToCelsius,
  mapWmoCodeToCondition,
  metersToMm,
  paToHpa,
  parseCoordinates,
  parseOpenMeteoResponse,
  parseWindyPointResponse,
  vectorToWind,
} from './weatherMath';

test('unit conversions preserve meteorological accuracy', () => {
  assert.equal(Math.round(kelvinToCelsius(273.15) * 100) / 100, 0);
  assert.equal(celsiusToFahrenheit(0), 32);
  assert.equal(celsiusToFahrenheit(100), 212);
  assert.equal(paToHpa(101325), 1013.25);
  assert.equal(metersToMm(0.0045), 4.5);
  assert.equal(Math.round(convertWindSpeed(10, 'km/h')), 36);
  assert.equal(Math.round(convertWindSpeed(10, 'kt') * 10) / 10, 19.4);
});

test('vectorToWind calculates meteorological FROM bearings and speeds accurately', () => {
  // Blowing toward East -> FROM West (270°)
  const west = vectorToWind(10, 0);
  assert.equal(west.speedMs, 10);
  assert.equal(west.dirDeg, 270);
  assert.equal(west.cardinal, 'W');

  // Blowing toward South -> FROM North (0°)
  const north = vectorToWind(0, -5);
  assert.equal(north.speedMs, 5);
  assert.equal(north.dirDeg, 0);
  assert.equal(north.cardinal, 'N');

  // Blowing toward North -> FROM South (180°)
  const south = vectorToWind(0, 7);
  assert.equal(south.speedMs, 7);
  assert.equal(south.dirDeg, 180);
  assert.equal(south.cardinal, 'S');

  // Diagonal 3-4-5 vector
  const diag = vectorToWind(-3, -4);
  assert.equal(diag.speedMs, 5);
  assert.equal(degreesToCardinal(diag.dirDeg), 'NE');
});

test('calculateFeelsLike handles wind chill, heat index, and mild passthrough', () => {
  assert.ok(calculateFeelsLike(0, 10, 50) < 0, 'cold windy feels colder');
  assert.ok(calculateFeelsLike(35, 1, 70) > 35, 'hot humid feels hotter');
  assert.equal(calculateFeelsLike(20, 3, 50), 20);
});

test('calculateDewPoint stays below dry bulb temperature when RH < 100%', () => {
  const dp = calculateDewPoint(25, 50);
  assert.ok(dp > 13 && dp < 15, `expected ~13.9°C, got ${dp}`);
  assert.equal(Math.round(calculateDewPoint(20, 100)), 20);
});

test('calculateSunTimes computes realistic sunrise and sunset for San Francisco', () => {
  const { sunriseTs, sunsetTs } = calculateSunTimes(37.7749, -122.4194, new Date('2026-06-21T12:00:00Z'));
  assert.ok(sunriseTs !== null && sunsetTs !== null);
  const daylightHours = (sunsetTs - sunriseTs) / 3_600_000;
  assert.ok(daylightHours > 13.5 && daylightHours < 15.5, `expected summer solstice daylight ~14.7h, got ${daylightHours}`);
});

test('parseCoordinates accepts valid formats and rejects out-of-range inputs', () => {
  assert.deepEqual(parseCoordinates('37.7749, -122.4194'), { lat: 37.7749, lon: -122.4194 });
  assert.deepEqual(parseCoordinates('49.809° N, 16.787° E'), { lat: 49.809, lon: 16.787 });
  assert.deepEqual(parseCoordinates('33.8688S 151.2093E'), { lat: -33.8688, lon: 151.2093 });
  assert.equal(parseCoordinates('San Francisco'), null);
  assert.ok(parseCoordinates('95.0, 10.0')?.error);
  assert.ok(parseCoordinates('40.0, 195.0')?.error);
  assert.equal(formatCoordPair(37.7749, -122.4194), '37.77°N, 122.42°W');
});

test('parseWindyPointResponse normalizes valid Windy v2 payload without fabricating missing fields', () => {
  const baseTs = Date.now();
  const ts = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => baseTs + i * 3 * 3_600_000);
  const raw = {
    ts,
    'temp-surface': ts.map((_, i) => 288.15 + i * 0.5),
    'dewpoint-surface': ts.map(() => 281.15),
    'wind_u-surface': ts.map(() => 4.0),
    'wind_v-surface': ts.map(() => 3.0),
    'gust-surface': ts.map(() => 7.5),
    'rh-surface': ts.map(() => 64),
    'pressure-surface': ts.map(() => 101500),
    'past3hprecip-surface': ts.map((_, i) => (i === 2 ? 0.0024 : 0)),
    'past3hconvprecip-surface': ts.map(() => 0),
    'past3hsnowprecip-surface': ts.map(() => 0),
    'lclouds-surface': ts.map(() => 20),
    'mclouds-surface': ts.map(() => 15),
    'hclouds-surface': ts.map(() => 10),
  };

  const bundle = parseWindyPointResponse(raw, 50.08, 14.44, 'gfs', 'NOAA GFS', 'Europe/Prague');
  assert.equal(bundle.provider, 'windy-point-v2');
  assert.equal(bundle.hourly.length, 8);
  assert.equal(bundle.hourly[0].tempC, 15);
  assert.equal(bundle.hourly[0].dewPointC, 8);
  assert.equal(bundle.hourly[0].windSpeedMs, 5);
  assert.equal(bundle.hourly[0].pressureHpa, 1015);
  assert.equal(bundle.hourly[2].precipMm, 2.4);
  assert.equal(bundle.hourly[0].precipProbPct, null);
  assert.equal(bundle.hourly[0].visibilityM, null);
  assert.ok(bundle.daily.length >= 1);
  assert.ok(bundle.current.todayHighC !== null && bundle.current.todayLowC !== null);
});

test('parseWindyPointResponse clamps dew point to dry-bulb temperature and rejects missing ts', () => {
  const now = Date.now();
  const raw = {
    ts: [now],
    'temp-surface': [282.65], // 9.5°C
    'dewpoint-surface': [284.35], // 11.2°C (physically invalid upstream reading)
    'wind_u-surface': [0],
    'wind_v-surface': [0],
  };
  const bundle = parseWindyPointResponse(raw, 52.52, 13.4, 'icon', 'DWD ICON', 'Europe/Berlin');
  assert.equal(bundle.hourly[0].tempC, 9.5);
  assert.equal(bundle.hourly[0].dewPointC, 9.5);

  assert.throws(
    () => parseWindyPointResponse({}, 52.52, 13.4, 'gfs', 'NOAA GFS'),
    /missing valid timestamp array/i
  );
});

test('mapWmoCodeToCondition handles day/night and unknown WMO codes', () => {
  assert.deepEqual(mapWmoCodeToCondition(0, true), { id: 'clear-day', label: 'Clear Sky' });
  assert.deepEqual(mapWmoCodeToCondition(0, false), { id: 'clear-night', label: 'Clear' });
  assert.deepEqual(mapWmoCodeToCondition(95, true), { id: 'thunderstorm', label: 'Thunderstorm' });
  assert.deepEqual(mapWmoCodeToCondition(null, false), { id: 'partly-cloudy-night', label: 'Variable' });
});

test('parseOpenMeteoResponse normalizes hourly and daily arrays cleanly', () => {
  const baseSec = Math.floor(Date.now() / 1000);
  const raw = {
    timezone: 'America/New_York',
    utc_offset_seconds: -18000,
    current: {
      time: baseSec,
      temperature_2m: 18.4,
      apparent_temperature: 17.9,
      relative_humidity_2m: 58,
      wind_speed_10m: 4.2,
      wind_direction_10m: 225,
      pressure_msl: 1016.2,
      precipitation: 0,
      cloud_cover: 35,
      weather_code: 2,
      is_day: 1,
    },
    hourly: {
      time: [baseSec, baseSec + 3600],
      temperature_2m: [18.4, 19.1],
      relative_humidity_2m: [58, 55],
      precipitation_probability: [10, 20],
      visibility: [16000, 16000],
      weather_code: [2, 1],
      is_day: [1, 1],
    },
    daily: {
      time: [baseSec],
      temperature_2m_min: [12.1],
      temperature_2m_max: [21.3],
      precipitation_sum: [0.2],
      precipitation_probability_max: [20],
      wind_speed_10m_max: [6.8],
      wind_direction_10m_dominant: [230],
      sunrise: [baseSec - 14400],
      sunset: [baseSec + 28800],
      weather_code: [2],
    },
  };
  const bundle = parseOpenMeteoResponse(raw, 40.7128, -74.006, 'ecmwf', 'ECMWF IFS', false, null);
  assert.equal(bundle.provider, 'open-meteo');
  assert.equal(bundle.timezone, 'America/New_York');
  assert.equal(bundle.current.tempC, 18.4);
  assert.equal(bundle.current.visibilityM, 16000);
  assert.ok(bundle.current.dewPointC !== null && bundle.current.dewPointC < 18.4);
  assert.equal(bundle.daily.length, 1);
  assert.equal(bundle.hourly.length, 2);
});
