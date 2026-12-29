import type {
  AppRuntimeConfig,
  GeoLocation,
  RadarTimelineResponse,
  WeatherForecastBundle,
  WeatherModel,
} from '../types/weather';

export class WeatherApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code = 'API_ERROR', status = 500) {
    super(message);
    this.name = 'WeatherApiError';
    this.code = code;
    this.status = status;
  }
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') ?? '';
  let payload: unknown = null;
  if (contentType.includes('application/json')) {
    try {
      payload = await res.json();
    } catch {
      // leave null
    }
  }
  if (!res.ok) {
    const errObj = (payload ?? {}) as { error?: string; message?: string };
    const isGateway = res.status === 502 || res.status === 503 || res.status === 504;
    throw new WeatherApiError(
      errObj.message ||
        (isGateway && !payload
          ? `Weather backend returned HTTP ${res.status} (gateway unavailable). Please retry in a moment.`
          : `Request failed with status ${res.status}.`),
      errObj.error || (isGateway ? 'GATEWAY_ERROR' : 'HTTP_ERROR'),
      res.status
    );
  }
  if (payload === null) {
    throw new WeatherApiError('Weather backend returned an invalid non-JSON response.', 'INVALID_RESPONSE', 502);
  }
  return payload as T;
}

async function fetchWithRetry(url: string, signal?: AbortSignal): Promise<Response> {
  const res = await fetch(url, { signal });
  if ((res.status === 502 || res.status === 503 || res.status === 504) && !res.headers.get('content-type')?.includes('application/json')) {
    await new Promise((resolve) => setTimeout(resolve, 650));
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    return fetch(url, { signal });
  }
  return res;
}

export async function fetchRuntimeConfig(signal?: AbortSignal): Promise<AppRuntimeConfig> {
  const res = await fetchWithRetry('/api/config', signal);
  return parseJsonOrThrow<AppRuntimeConfig>(res);
}

export async function fetchForecast(
  lat: number,
  lon: number,
  model: WeatherModel,
  signal?: AbortSignal
): Promise<WeatherForecastBundle> {
  const params = new URLSearchParams({
    lat: lat.toFixed(4),
    lon: lon.toFixed(4),
    model,
  });
  const res = await fetchWithRetry(`/api/forecast?${params.toString()}`, signal);
  return parseJsonOrThrow<WeatherForecastBundle>(res);
}

export async function searchLocations(query: string, signal?: AbortSignal): Promise<GeoLocation[]> {
  const params = new URLSearchParams({ q: query.trim() });
  const res = await fetch(`/api/geocode?${params.toString()}`, { signal });
  const data = await parseJsonOrThrow<{ results: GeoLocation[] }>(res);
  return data.results ?? [];
}

export async function reverseGeocode(lat: number, lon: number, signal?: AbortSignal): Promise<GeoLocation> {
  const params = new URLSearchParams({ lat: lat.toFixed(4), lon: lon.toFixed(4) });
  const res = await fetch(`/api/reverse-geocode?${params.toString()}`, { signal });
  return parseJsonOrThrow<GeoLocation>(res);
}

export async function fetchRadarTimeline(signal?: AbortSignal): Promise<RadarTimelineResponse> {
  const res = await fetch('/api/radar', { signal });
  return parseJsonOrThrow<RadarTimelineResponse>(res);
}
