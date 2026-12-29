export type TempUnit = 'C' | 'F';
export type WindUnit = 'km/h' | 'm/s' | 'kt' | 'mph';
export type WeatherModel = 'ecmwf' | 'gfs' | 'icon';
export type MapOverlayLayer = 'wind' | 'rain' | 'temp' | 'pressure' | 'clouds';
export type MapEngineMode = 'windy' | 'radar';

export type WeatherConditionId =
  | 'clear-day'
  | 'clear-night'
  | 'partly-cloudy-day'
  | 'partly-cloudy-night'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'heavy-rain'
  | 'snow'
  | 'thunderstorm'
  | 'windy';

export interface GeoLocation {
  name: string;
  region?: string;
  country: string;
  countryCode?: string;
  lat: number;
  lon: number;
  timezone?: string;
  elevation?: number;
  source?: 'default' | 'search' | 'geolocation' | 'coordinates' | 'map';
}

export interface HourlyForecastPoint {
  ts: number; // UTC epoch ms
  tempC: number | null;
  feelsLikeC: number | null;
  dewPointC: number | null;
  rhPct: number | null;
  windSpeedMs: number | null;
  windGustMs: number | null;
  windDirDeg: number | null; // meteorological FROM direction (0=N, 90=E, 180=S, 270=W)
  pressureHpa: number | null;
  precipMm: number | null;
  precipProbPct: number | null;
  cloudPct: number | null;
  visibilityM: number | null;
  condition: WeatherConditionId;
  conditionLabel: string;
  isDay: boolean;
}

export interface DailyForecastPoint {
  dateKey: string; // YYYY-MM-DD in location local time
  ts: number; // noon or midnight UTC ms for that day
  tempMinC: number | null;
  tempMaxC: number | null;
  precipSumMm: number | null;
  precipProbMaxPct: number | null;
  windMaxMs: number | null;
  windDirDeg: number | null;
  pressureAvgHpa: number | null;
  rhAvgPct: number | null;
  cloudAvgPct: number | null;
  sunriseTs: number | null;
  sunsetTs: number | null;
  condition: WeatherConditionId;
  conditionLabel: string;
}

export interface CurrentConditionsData {
  ts: number;
  tempC: number | null;
  feelsLikeC: number | null;
  dewPointC: number | null;
  rhPct: number | null;
  windSpeedMs: number | null;
  windGustMs: number | null;
  windDirDeg: number | null;
  pressureHpa: number | null;
  precipMm: number | null;
  cloudPct: number | null;
  visibilityM: number | null;
  condition: WeatherConditionId;
  conditionLabel: string;
  isDay: boolean;
  todayHighC: number | null;
  todayLowC: number | null;
  sunriseTs: number | null;
  sunsetTs: number | null;
}

export type ForecastProvider = 'windy-point-v2' | 'open-meteo';

export interface WeatherForecastBundle {
  provider: ForecastProvider;
  providerLabel: string;
  model: string;
  modelLabel: string;
  lat: number;
  lon: number;
  timezone: string;
  utcOffsetSeconds: number;
  fetchedAt: number;
  windyPointConfigured: boolean;
  warning?: string | null;
  current: CurrentConditionsData;
  hourly: HourlyForecastPoint[];
  daily: DailyForecastPoint[];
}

export interface AppRuntimeConfig {
  windyPointConfigured: boolean;
  windyMapKeyConfigured: boolean;
  windyMapKey?: string | null;
  supportedModels: Array<{
    id: WeatherModel;
    label: string;
    providerNote: string;
  }>;
}

export interface RadarFrame {
  time: number; // unix seconds
  path: string;
}

export interface RadarTimelineResponse {
  host: string;
  past: RadarFrame[];
  nowcast: RadarFrame[];
  generated: number;
}
