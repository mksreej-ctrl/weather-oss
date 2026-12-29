import { useMemo, useState } from 'react';
import { ChevronDown, Droplets, Gauge, Sunrise, Sunset, Wind } from 'lucide-react';
import type { TempUnit, WeatherForecastBundle, WindUnit } from '../types/weather';
import {
  degreesToCardinal,
  formatDayLabel,
  formatLocalTime,
  formatPrecip,
  formatPressure,
  formatTemp,
  formatWind,
  isFiniteNumber,
} from '../utils/weatherMath';
import { WeatherIcon } from './WeatherIcon';

interface DailyForecastProps {
  forecast: WeatherForecastBundle;
  tempUnit: TempUnit;
  windUnit: WindUnit;
}

export function DailyForecast({ forecast, tempUnit, windUnit }: DailyForecastProps) {
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const { daily, timezone, current } = forecast;

  const { weekMin, weekMax } = useMemo(() => {
    const mins = daily.map((d) => d.tempMinC).filter(isFiniteNumber);
    const maxs = daily.map((d) => d.tempMaxC).filter(isFiniteNumber);
    if (mins.length === 0 || maxs.length === 0) {
      return { weekMin: 0, weekMax: 10 };
    }
    const min = Math.min(...mins);
    const max = Math.max(...maxs);
    return { weekMin: min, weekMax: max === min ? min + 1 : max };
  }, [daily]);

  const span = weekMax - weekMin;

  return (
    <section
      id="daily"
      aria-label="7-day weather forecast"
      className="panel-surface rounded-2xl overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-400/12 px-5 sm:px-6 py-4">
        <div>
          <h2 className="text-base font-semibold text-white">7-Day Forecast</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Select any day to inspect wind, pressure, cloud cover, and solar times
          </p>
        </div>
        <span className="font-mono text-xs text-slate-400 tabular-nums">
          Range {formatTemp(weekMin, tempUnit)} – {formatTemp(weekMax, tempUnit)}{tempUnit}
        </span>
      </div>

      <div className="divide-y divide-slate-400/10">
        {daily.map((day, idx) => {
          const { dayName, shortDate } = formatDayLabel(day.dateKey, idx);
          const isOpen = expandedDay === day.dateKey;
          const leftPct =
            day.tempMinC !== null ? ((day.tempMinC - weekMin) / span) * 100 : 0;
          const widthPct =
            day.tempMinC !== null && day.tempMaxC !== null
              ? Math.max(4, ((day.tempMaxC - day.tempMinC) / span) * 100)
              : 100;
          const nowDotPct =
            idx === 0 && isFiniteNumber(current.tempC)
              ? Math.max(0, Math.min(100, ((current.tempC - weekMin) / span) * 100))
              : null;

          return (
            <div key={day.dateKey}>
              <button
                type="button"
                onClick={() => setExpandedDay(isOpen ? null : day.dateKey)}
                aria-expanded={isOpen}
                className={`flex w-full items-center gap-3 sm:gap-5 px-5 sm:px-6 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-400 cursor-pointer ${
                  isOpen ? 'bg-slate-800/40' : 'hover:bg-slate-800/30'
                }`}
              >
                <div className="w-20 sm:w-28 shrink-0">
                  <p className={`text-sm font-medium ${idx === 0 ? 'text-cyan-200' : 'text-slate-100'}`}>
                    {dayName}
                  </p>
                  <p className="font-mono text-[11px] text-slate-400">{shortDate}</p>
                </div>

                <div className="flex w-28 sm:w-36 shrink-0 items-center gap-2.5">
                  <WeatherIcon condition={day.condition} className="h-5 w-5 shrink-0" />
                  <span className="text-xs text-slate-300 truncate">{day.conditionLabel}</span>
                </div>

                <div className="hidden sm:flex w-24 shrink-0 items-center gap-1.5 font-mono text-xs text-sky-300/90 tabular-nums">
                  <Droplets className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                  {day.precipProbMaxPct !== null
                    ? `${day.precipProbMaxPct}%`
                    : formatPrecip(day.precipSumMm)}
                </div>

                {/* Temperature min/max range bar */}
                <div className="flex flex-1 items-center gap-3 min-w-[120px]">
                  <span className="w-9 text-right font-mono text-xs text-slate-400 tabular-nums">
                    {formatTemp(day.tempMinC, tempUnit)}
                  </span>
                  <div className="relative h-1.5 flex-1 rounded-full bg-slate-800/90">
                    <div
                      className="absolute top-0 bottom-0 rounded-full"
                      style={{
                        left: `${Math.max(0, Math.min(100, leftPct))}%`,
                        width: `${Math.max(4, Math.min(100 - leftPct, widthPct))}%`,
                        background: 'linear-gradient(90deg, #38BDF8 0%, #22D3EE 45%, #F59E0B 100%)',
                      }}
                    />
                    {nowDotPct !== null && (
                      <span
                        className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#050912] bg-white shadow"
                        style={{ left: `${nowDotPct}%` }}
                        title="Current temperature"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <span className="w-9 font-mono text-xs font-medium text-slate-100 tabular-nums">
                    {formatTemp(day.tempMaxC, tempUnit)}
                  </span>
                </div>

                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                    isOpen ? 'rotate-180 text-cyan-300' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {isOpen && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-slate-400/10 bg-slate-900/45 px-5 py-4 font-mono text-xs tabular-nums">
                  <div>
                    <p className="font-sans text-[11px] text-slate-400 flex items-center gap-1.5">
                      <Wind className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                      Max Wind
                    </p>
                    <p className="mt-1 text-slate-100">
                      {formatWind(day.windMaxMs, windUnit)}
                      {day.windDirDeg !== null ? ` · ${degreesToCardinal(day.windDirDeg)}` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="font-sans text-[11px] text-slate-400 flex items-center gap-1.5">
                      <Droplets className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                      Precipitation
                    </p>
                    <p className="mt-1 text-slate-100">
                      {formatPrecip(day.precipSumMm)}
                      {day.precipProbMaxPct !== null ? ` · ${day.precipProbMaxPct}%` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="font-sans text-[11px] text-slate-400 flex items-center gap-1.5">
                      <Gauge className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
                      Avg Pressure / RH
                    </p>
                    <p className="mt-1 text-slate-100">
                      {formatPressure(day.pressureAvgHpa)}
                      {day.rhAvgPct !== null ? ` · ${day.rhAvgPct}%` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="font-sans text-[11px] text-slate-400 flex items-center gap-1.5">
                      <Sunrise className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      Solar Cycle
                    </p>
                    <p className="mt-1 inline-flex items-center gap-2 text-slate-100">
                      <span>{day.sunriseTs !== null ? formatLocalTime(day.sunriseTs, timezone) : '—'}</span>
                      <Sunset className="h-3 w-3 text-orange-400" aria-hidden="true" />
                      <span>{day.sunsetTs !== null ? formatLocalTime(day.sunsetTs, timezone) : '—'}</span>
                    </p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
