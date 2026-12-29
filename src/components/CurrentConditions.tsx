import {
  ArrowDown,
  ArrowUp,
  Cloud,
  CloudRain,
  Droplets,
  Eye,
  Gauge,
  Sunrise,
  Sunset,
} from 'lucide-react';
import type { GeoLocation, TempUnit, WeatherForecastBundle, WindUnit } from '../types/weather';
import {
  degreesToCardinal,
  formatCoordPair,
  formatLocalTime,
  formatPrecip,
  formatPressure,
  formatTemp,
  formatVisibility,
  formatWind,
  isFiniteNumber,
} from '../utils/weatherMath';
import { WeatherIcon } from './WeatherIcon';

interface CurrentConditionsProps {
  location: GeoLocation;
  forecast: WeatherForecastBundle;
  tempUnit: TempUnit;
  windUnit: WindUnit;
}

function WindCompassRose({ dirDeg }: { dirDeg: number | null }) {
  const rotation = dirDeg !== null ? (dirDeg + 180) % 360 : 0;
  return (
    <svg
      viewBox="0 0 40 40"
      className="h-9 w-9 shrink-0"
      aria-hidden="true"
    >
      <circle
        cx="20"
        cy="20"
        r="17"
        fill="rgba(15,23,42,0.7)"
        stroke="rgba(148,163,184,0.22)"
        strokeWidth="1"
      />
      <text x="20" y="7.5" textAnchor="middle" fill="#64748B" fontSize="5.5" fontFamily="JetBrains Mono, monospace">
        N
      </text>
      <text x="20" y="36" textAnchor="middle" fill="#475569" fontSize="5" fontFamily="JetBrains Mono, monospace">
        S
      </text>
      <text x="34.5" y="21.8" textAnchor="middle" fill="#475569" fontSize="5" fontFamily="JetBrains Mono, monospace">
        E
      </text>
      <text x="5.5" y="21.8" textAnchor="middle" fill="#475569" fontSize="5" fontFamily="JetBrains Mono, monospace">
        W
      </text>
      {dirDeg !== null && (
        <g transform={`rotate(${rotation} 20 20)`}>
          <polygon points="20,9 23,23 20,20 17,23" fill="#22D3EE" />
          <circle cx="20" cy="20" r="1.6" fill="#050912" />
        </g>
      )}
    </svg>
  );
}

function getLocalMinutesOfDay(ts: number, timezone: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(ts));
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    return h * 60 + m;
  } catch {
    const d = new Date(ts);
    return d.getUTCHours() * 60 + d.getUTCMinutes();
  }
}

function SolarArc({
  nowTs,
  sunriseTs,
  sunsetTs,
  timezone,
}: {
  nowTs: number;
  sunriseTs: number | null;
  sunsetTs: number | null;
  timezone: string;
}) {
  const valid = sunriseTs !== null && sunsetTs !== null;
  let progress = 0;
  let isDay = false;

  if (valid) {
    const nowMin = getLocalMinutesOfDay(nowTs, timezone);
    const riseMin = getLocalMinutesOfDay(sunriseTs, timezone);
    let setMin = getLocalMinutesOfDay(sunsetTs, timezone);
    let adjNow = nowMin;
    if (setMin <= riseMin) {
      setMin += 1440;
      if (adjNow < riseMin) adjNow += 1440;
    }
    isDay = adjNow >= riseMin && adjNow <= setMin;
    progress = Math.min(1, Math.max(0, (adjNow - riseMin) / Math.max(1, setMin - riseMin)));
  }

  // Quadratic curve from (14, 34) via control (90, -4) to (166, 34)
  const t = progress;
  const sunX = (1 - t) * (1 - t) * 14 + 2 * (1 - t) * t * 90 + t * t * 166;
  const sunY = (1 - t) * (1 - t) * 34 + 2 * (1 - t) * t * -4 + t * t * 34;

  return (
    <div className="flex flex-col gap-1.5 border-t border-slate-400/12 pt-3.5">
      <svg viewBox="0 0 180 42" className="h-9 w-full max-w-[260px]" aria-hidden="true">
        <defs>
          <linearGradient id="solarElapsedGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FDE047" stopOpacity="0.95" />
          </linearGradient>
        </defs>
        <line x1="6" y1="34" x2="174" y2="34" stroke="rgba(148,163,184,0.28)" strokeWidth="1" />
        <path
          d="M 14 34 Q 90 -4 166 34"
          fill="none"
          stroke="rgba(148,163,184,0.3)"
          strokeWidth="1.35"
          strokeDasharray="3 3"
        />
        {isDay && progress > 0 && (
          <path
            d="M 14 34 Q 90 -4 166 34"
            fill="none"
            pathLength={100}
            stroke="url(#solarElapsedGrad)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={`${Math.round(progress * 100)} 100`}
          />
        )}
        {isDay && (
          <>
            <circle cx={sunX} cy={sunY} r="7.5" fill="rgba(251,191,36,0.22)" />
            <circle cx={sunX} cy={sunY} r="3.6" fill="#FDE047" stroke="#050912" strokeWidth="1" />
          </>
        )}
        <circle cx="14" cy="34" r="2.4" fill="#FBBF24" />
        <circle cx="166" cy="34" r="2.4" fill="#FB923C" />
      </svg>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 font-mono text-xs text-slate-400 tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          <Sunrise className="h-3.5 w-3.5 text-amber-300/90" aria-hidden="true" />
          <span>Sunrise</span>
          <span className="text-slate-100">
            {sunriseTs !== null ? formatLocalTime(sunriseTs, timezone) : '—'}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Sunset className="h-3.5 w-3.5 text-orange-400/90" aria-hidden="true" />
          <span>Sunset</span>
          <span className="text-slate-100">
            {sunsetTs !== null ? formatLocalTime(sunsetTs, timezone) : '—'}
          </span>
        </span>
      </div>
    </div>
  );
}

function MeterBar({ ratio, gradient }: { ratio: number; gradient: string }) {
  const pct = Math.max(4, Math.min(100, ratio * 100));
  return (
    <div className="mt-2.5 h-1 w-full rounded-full bg-slate-800/80 overflow-hidden" aria-hidden="true">
      <div
        className="h-full rounded-full transition-all duration-300"
        style={{ width: `${pct}%`, background: gradient }}
      />
    </div>
  );
}

export function CurrentConditions({ location, forecast, tempUnit, windUnit }: CurrentConditionsProps) {
  const { current, timezone } = forecast;
  const windCardinal = degreesToCardinal(current.windDirDeg);

  const pressureRatio = isFiniteNumber(current.pressureHpa)
    ? (current.pressureHpa - 975) / (1045 - 975)
    : null;

  return (
    <section
      aria-label="Current weather conditions"
      className="panel-surface rounded-2xl overflow-hidden"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Primary current station readout */}
        <div className="flex flex-col justify-between gap-5 p-5 sm:p-6 lg:col-span-5 lg:border-r lg:border-slate-400/12 bg-gradient-to-br from-cyan-500/[0.04] via-transparent to-blue-600/[0.04]">
          <div>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white text-balance">
                {location.name}
              </h1>
              <span className="text-sm sm:text-base text-slate-400">
                {location.region && location.region !== location.name ? `${location.region}, ` : ''}
                {location.country}
              </span>
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs text-slate-400 tabular-nums">
              <span>{formatCoordPair(location.lat, location.lon)}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>Local {formatLocalTime(current.ts, timezone)}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-cyan-300/90">{forecast.modelLabel}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-300/15 bg-gradient-to-br from-slate-800/80 to-slate-900/90 shadow-inner">
                <WeatherIcon condition={current.condition} className="h-9 w-9" strokeWidth={1.6} />
              </div>
              <div>
                <div className="flex items-baseline gap-0.5 font-mono tabular-nums">
                  <span className="text-6xl sm:text-[64px] leading-none font-medium tracking-tight text-white">
                    {formatTemp(current.tempC, tempUnit, false)}
                  </span>
                  <span className="self-start mt-1 text-2xl font-normal text-cyan-300">°{tempUnit}</span>
                </div>
                <p className="mt-1.5 text-sm font-medium text-slate-200">{current.conditionLabel}</p>
              </div>
            </div>

            <div className="text-left sm:text-right font-mono text-xs tabular-nums pb-1">
              <p className="text-slate-400">
                Feels like{' '}
                <span className="text-slate-100 font-medium">
                  {formatTemp(current.feelsLikeC, tempUnit)}
                  {tempUnit}
                </span>
              </p>
              <div className="mt-2 flex items-center sm:justify-end gap-3 text-slate-200">
                <span className="inline-flex items-center gap-1" title="Today's high">
                  <ArrowUp className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  {formatTemp(current.todayHighC, tempUnit)}
                </span>
                <span className="inline-flex items-center gap-1" title="Today's low">
                  <ArrowDown className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                  {formatTemp(current.todayLowC, tempUnit)}
                </span>
              </div>
            </div>
          </div>

          <SolarArc
            nowTs={current.ts}
            sunriseTs={current.sunriseTs}
            sunsetTs={current.sunsetTs}
            timezone={timezone}
          />
        </div>

        {/* Hairline-divided 6-cell atmospheric instrument matrix */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:col-span-7 border-t lg:border-t-0 border-slate-400/12">
          {/* Wind with live compass rose */}
          <div className="flex flex-col justify-between gap-2 p-5 sm:p-6 border-b border-r border-slate-400/12">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-medium text-slate-400">Wind</span>
              <WindCompassRose dirDeg={current.windDirDeg} />
            </div>
            <div>
              <p className="font-mono text-2xl font-medium tracking-tight text-white tabular-nums">
                {formatWind(current.windSpeedMs, windUnit)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {current.windDirDeg !== null
                  ? `${windCardinal} (${current.windDirDeg}°)${
                      current.windGustMs !== null ? ` · Gust ${formatWind(current.windGustMs, windUnit)}` : ''
                    }`
                  : 'Direction unavailable'}
              </p>
            </div>
          </div>

          {/* Humidity with subtle saturation bar */}
          <div className="flex flex-col justify-between gap-2 p-5 sm:p-6 border-b sm:border-r border-slate-400/12">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Humidity</span>
              <Droplets className="h-4 w-4 text-sky-400" aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono text-2xl font-medium tracking-tight text-white tabular-nums">
                {current.rhPct !== null ? `${current.rhPct}%` : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {current.dewPointC !== null
                  ? `Dew point ${formatTemp(current.dewPointC, tempUnit)}${tempUnit}`
                  : 'Dew point unavailable'}
              </p>
              {current.rhPct !== null && (
                <MeterBar
                  ratio={current.rhPct / 100}
                  gradient="linear-gradient(90deg, #0284C7 0%, #22D3EE 100%)"
                />
              )}
            </div>
          </div>

          {/* Pressure with synoptic range meter */}
          <div className="flex flex-col justify-between gap-2 p-5 sm:p-6 border-b border-r sm:border-r-0 border-slate-400/12">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Pressure</span>
              <Gauge className="h-4 w-4 text-blue-400" aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono text-2xl font-medium tracking-tight text-white tabular-nums">
                {formatPressure(current.pressureHpa)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {current.pressureHpa !== null
                  ? current.pressureHpa >= 1020
                    ? 'High pressure ridge'
                    : current.pressureHpa <= 1005
                      ? 'Low pressure system'
                      : 'Standard sea-level'
                  : 'Barometric unavailable'}
              </p>
              {pressureRatio !== null && (
                <MeterBar
                  ratio={pressureRatio}
                  gradient="linear-gradient(90deg, #6366F1 0%, #38BDF8 55%, #F59E0B 100%)"
                />
              )}
            </div>
          </div>

          {/* Visibility */}
          <div className="flex flex-col justify-between gap-2 p-5 sm:p-6 border-b sm:border-b-0 sm:border-r border-slate-400/12">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Visibility</span>
              <Eye className="h-4 w-4 text-slate-300" aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono text-2xl font-medium tracking-tight text-white tabular-nums">
                {formatVisibility(current.visibilityM, tempUnit)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {current.visibilityM !== null
                  ? current.visibilityM >= 10_000
                    ? 'Clear horizon'
                    : current.visibilityM >= 4_000
                      ? 'Moderate haze'
                      : 'Reduced visibility'
                  : `Not in ${forecast.modelLabel} feed`}
              </p>
            </div>
          </div>

          {/* Cloud Cover with coverage bar */}
          <div className="flex flex-col justify-between gap-2 p-5 sm:p-6 border-r border-slate-400/12">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Cloud Cover</span>
              <Cloud className="h-4 w-4 text-slate-300" aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono text-2xl font-medium tracking-tight text-white tabular-nums">
                {current.cloudPct !== null ? `${current.cloudPct}%` : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {current.cloudPct !== null
                  ? current.cloudPct >= 80
                    ? 'Overcast sky deck'
                    : current.cloudPct >= 30
                      ? 'Broken coverage'
                      : 'Mostly clear sky'
                  : 'Coverage unavailable'}
              </p>
              {current.cloudPct !== null && (
                <MeterBar
                  ratio={current.cloudPct / 100}
                  gradient="linear-gradient(90deg, #475569 0%, #CBD5E1 100%)"
                />
              )}
            </div>
          </div>

          {/* Precipitation */}
          <div className="flex flex-col justify-between gap-2 p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Precipitation</span>
              <CloudRain className="h-4 w-4 text-cyan-300" aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono text-2xl font-medium tracking-tight text-white tabular-nums">
                {formatPrecip(current.precipMm)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {forecast.provider === 'windy-point-v2'
                  ? 'Past 3-hour total'
                  : 'Current hourly rate'}
              </p>
              {isFiniteNumber(current.precipMm) && (
                current.precipMm > 0 ? (
                  <MeterBar
                    ratio={Math.min(1, current.precipMm / 15)}
                    gradient="linear-gradient(90deg, #0EA5E9 0%, #3B82F6 60%, #818CF8 100%)"
                  />
                ) : (
                  <div className="mt-2.5 h-1 w-full rounded-full bg-slate-800/80" aria-hidden="true" />
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
