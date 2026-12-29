import type { GeoLocation, MapOverlayLayer, WeatherModel } from '../types/weather';

export const DEFAULT_LOCATION: GeoLocation = {
  name: 'San Francisco',
  region: 'California',
  country: 'United States',
  countryCode: 'US',
  lat: 37.7749,
  lon: -122.4194,
  timezone: 'America/Los_Angeles',
  source: 'default',
};

export const GLOBAL_STATIONS: GeoLocation[] = [
  DEFAULT_LOCATION,
  { name: 'London', region: 'England', country: 'United Kingdom', countryCode: 'GB', lat: 51.5074, lon: -0.1278, timezone: 'Europe/London', source: 'search' },
  { name: 'Tokyo', region: 'Tokyo', country: 'Japan', countryCode: 'JP', lat: 35.6762, lon: 139.6503, timezone: 'Asia/Tokyo', source: 'search' },
  { name: 'Prague', region: 'Prague', country: 'Czechia', countryCode: 'CZ', lat: 50.0755, lon: 14.4378, timezone: 'Europe/Prague', source: 'search' },
  { name: 'New York', region: 'New York', country: 'United States', countryCode: 'US', lat: 40.7128, lon: -74.006, timezone: 'America/New_York', source: 'search' },
  { name: 'Sydney', region: 'New South Wales', country: 'Australia', countryCode: 'AU', lat: -33.8688, lon: 151.2093, timezone: 'Australia/Sydney', source: 'search' },
  { name: 'Reykjavík', region: 'Capital Region', country: 'Iceland', countryCode: 'IS', lat: 64.1466, lon: -21.9426, timezone: 'Atlantic/Reykjavik', source: 'search' },
  { name: 'Singapore', region: 'Central Singapore', country: 'Singapore', countryCode: 'SG', lat: 1.3521, lon: 103.8198, timezone: 'Asia/Singapore', source: 'search' },
];

export const WEATHER_MODELS: Array<{
  id: WeatherModel;
  label: string;
  fullName: string;
  windyEmbedModel: string;
  windyPointModel: string;
  resolution: string;
}> = [
  {
    id: 'ecmwf',
    label: 'ECMWF',
    fullName: 'ECMWF IFS',
    windyEmbedModel: 'ecmwf',
    windyPointModel: 'gfs', // Note: Windy Point Forecast API free tier uses gfs/icon; ecmwf requires paid tier
    resolution: '9 km global',
  },
  {
    id: 'gfs',
    label: 'GFS',
    fullName: 'NOAA GFS',
    windyEmbedModel: 'gfs',
    windyPointModel: 'gfs',
    resolution: '22 km global',
  },
  {
    id: 'icon',
    label: 'ICON',
    fullName: 'DWD ICON',
    windyEmbedModel: 'icon',
    windyPointModel: 'icon',
    resolution: '13 km global',
  },
];

export interface MapLayerMeta {
  id: MapOverlayLayer;
  label: string;
  shortLabel: string;
  windyOverlay: string;
  unitLabel: string;
  legendGradient: string;
  ticks: string[];
  description: string;
}

export const MAP_LAYERS: MapLayerMeta[] = [
  {
    id: 'wind',
    label: 'Wind Speed',
    shortLabel: 'Wind',
    windyOverlay: 'wind',
    unitLabel: 'km/h',
    legendGradient: 'linear-gradient(90deg, #1E3A8A 0%, #0EA5E9 25%, #22D3EE 45%, #34D399 65%, #F59E0B 82%, #DC2626 100%)',
    ticks: ['0', '15', '30', '50', '75', '100+'],
    description: 'Surface wind velocity at 10 m with animated streamline particles',
  },
  {
    id: 'rain',
    label: 'Rain & Thunder',
    shortLabel: 'Rain',
    windyOverlay: 'rain',
    unitLabel: 'mm/3h',
    legendGradient: 'linear-gradient(90deg, #0F172A 0%, #1D4ED8 22%, #06B6D4 48%, #22C55E 68%, #EAB308 85%, #EF4444 100%)',
    ticks: ['0', '0.5', '2', '5', '10', '20+'],
    description: 'Accumulated precipitation rate and convective storm cells',
  },
  {
    id: 'temp',
    label: 'Temperature',
    shortLabel: 'Temp',
    windyOverlay: 'temp',
    unitLabel: '°C',
    legendGradient: 'linear-gradient(90deg, #3B0764 0%, #2563EB 20%, #06B6D4 38%, #22C55E 56%, #FACC15 76%, #EA580C 90%, #991B1B 100%)',
    ticks: ['-20°', '-5°', '5°', '15°', '25°', '40°'],
    description: 'Air temperature at 2 m above ground level',
  },
  {
    id: 'pressure',
    label: 'Pressure',
    shortLabel: 'Pressure',
    windyOverlay: 'pressure',
    unitLabel: 'hPa',
    legendGradient: 'linear-gradient(90deg, #6D28D9 0%, #2563EB 28%, #0EA5E9 50%, #14B8A6 70%, #F59E0B 88%, #DC2626 100%)',
    ticks: ['960', '985', '1005', '1013', '1025', '1045'],
    description: 'Mean sea-level barometric pressure and synoptic isobars',
  },
  {
    id: 'clouds',
    label: 'Cloud Cover',
    shortLabel: 'Clouds',
    windyOverlay: 'clouds',
    unitLabel: '%',
    legendGradient: 'linear-gradient(90deg, #0B1220 0%, #1E293B 25%, #475569 52%, #94A3B8 78%, #F1F5F9 100%)',
    ticks: ['0%', '20%', '40%', '60%', '80%', '100%'],
    description: 'Total atmospheric cloud coverage across low, mid, and high decks',
  },
];

export const RADAR_LEGEND = {
  unitLabel: 'dBZ',
  legendGradient: 'linear-gradient(90deg, #0C4A6E 0%, #0284C7 22%, #22D3EE 42%, #22C55E 62%, #FACC15 78%, #F97316 90%, #DC2626 100%)',
  ticks: ['Light', 'Mod', 'Heavy', 'Storm'],
};
