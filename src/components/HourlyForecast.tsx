import { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Droplets, Navigation } from 'lucide-react';
import type { TempUnit, WeatherForecastBundle, WindUnit } from '../types/weather';
import {
  convertTemp,
  convertWindSpeed,
  formatLocalHour,
  formatPrecip,
  formatTemp,
  formatWind,
  roundTo,
} from '../utils/weatherMath';
import { WeatherIcon } from './WeatherIcon';

interface HourlyForecastProps {
  forecast: WeatherForecastBundle;
  tempUnit: TempUnit;
  windUnit: WindUnit;
}

type ChartView = 'temp' | 'wind' | 'atmosphere';

export function HourlyForecast({ forecast, tempUnit, windUnit }: HourlyForecastProps) {
  const [chartView, setChartView] = useState<ChartView>('temp');
  const { hourly, timezone } = forecast;

  const timelineItems = useMemo(() => hourly.slice(0, 24), [hourly]);

  const chartData = useMemo(
    () =>
      hourly.slice(0, 36).map((pt, idx) => ({
        label: idx === 0 ? 'Now' : formatLocalHour(pt.ts, timezone),
        temp: pt.tempC !== null ? roundTo(convertTemp(pt.tempC, tempUnit), 1) : null,
        dewPoint: pt.dewPointC !== null ? roundTo(convertTemp(pt.dewPointC, tempUnit), 1) : null,
        precip: pt.precipMm,
        precipProb: pt.precipProbPct,
        wind: pt.windSpeedMs !== null ? roundTo(convertWindSpeed(pt.windSpeedMs, windUnit), 1) : null,
        gust: pt.windGustMs !== null ? roundTo(convertWindSpeed(pt.windGustMs, windUnit), 1) : null,
        pressure: pt.pressureHpa,
        humidity: pt.rhPct,
      })),
    [hourly, timezone, tempUnit, windUnit]
  );

  const hasPrecipProb = useMemo(
    () => timelineItems.some((pt) => pt.precipProbPct !== null),
    [timelineItems]
  );

  const subtitleText = useMemo(() => {
    if (timelineItems.length < 2) {
      return `Times shown in ${timezone}`;
    }
    const stepHours = Math.max(
      1,
      Math.round((timelineItems[1].ts - timelineItems[0].ts) / 3_600_000)
    );
    const totalHours = Math.max(
      stepHours,
      Math.round((timelineItems[timelineItems.length - 1].ts - timelineItems[0].ts) / 3_600_000)
    );
    return stepHours > 1
      ? `Next ${totalHours} hours (${stepHours}-hour intervals) · Times shown in ${timezone}`
      : `Next ${timelineItems.length} hours · Times shown in ${timezone}`;
  }, [timelineItems, timezone]);

  return (
    <section
      id="hourly"
      aria-label="Hourly weather forecast"
      className="panel-surface rounded-2xl overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/12 px-5 sm:px-6 py-4">
        <div>
          <h2 className="text-base font-semibold text-white">Hourly Forecast</h2>
          <p className="mt-0.5 text-xs text-slate-400">{subtitleText}</p>
        </div>

        <div
          role="group"
          aria-label="Forecast chart metric"
          className="inline-flex items-center rounded-lg border border-slate-400/15 bg-slate-950/60 p-0.5"
        >
          {(
            [
              { id: 'temp', label: 'Temp & Rain' },
              { id: 'wind', label: 'Wind & Gusts' },
              { id: 'atmosphere', label: 'Pressure & RH' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setChartView(tab.id)}
              aria-pressed={chartView === tab.id}
              className={`h-8 rounded-md px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                chartView === tab.id
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Horizontally scrollable hourly timeline */}
      <div className="slim-scroll overflow-x-auto border-b border-slate-400/12">
        <div className="flex min-w-max divide-x divide-slate-400/10">
          {timelineItems.map((pt, idx) => {
            const rainRatio = hasPrecipProb
              ? (pt.precipProbPct ?? 0) / 100
              : Math.min(1, (pt.precipMm ?? 0) / 8);
            return (
              <div
                key={pt.ts}
                className={`relative flex w-[90px] flex-col items-center gap-2.5 px-2.5 py-4 transition-colors ${
                  idx === 0
                    ? 'bg-gradient-to-b from-cyan-500/12 to-transparent'
                    : 'hover:bg-slate-800/35'
                }`}
              >
                {idx === 0 && (
                  <span
                    className="absolute inset-x-0 top-0 h-0.5 bg-cyan-400"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`font-mono text-xs tabular-nums ${
                    idx === 0 ? 'font-semibold text-cyan-300' : 'text-slate-400'
                  }`}
                >
                  {idx === 0 ? 'Now' : formatLocalHour(pt.ts, timezone)}
                </span>

                <WeatherIcon condition={pt.condition} className="h-5 w-5" />

                <span className="font-mono text-sm font-medium text-white tabular-nums">
                  {formatTemp(pt.tempC, tempUnit)}
                </span>

                <div className="flex w-full flex-col items-center gap-1">
                  <span
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-sky-300/90 tabular-nums"
                    title={hasPrecipProb ? 'Precipitation probability' : 'Precipitation amount'}
                  >
                    <Droplets className="h-3 w-3 shrink-0 opacity-80" aria-hidden="true" />
                    {hasPrecipProb
                      ? pt.precipProbPct !== null
                        ? `${pt.precipProbPct}%`
                        : '—'
                      : pt.precipMm !== null && pt.precipMm > 0
                        ? formatPrecip(pt.precipMm)
                        : '0 mm'}
                  </span>
                  <div className="h-1 w-12 rounded-full bg-slate-800/95 overflow-hidden" aria-hidden="true">
                    {rainRatio > 0 && (
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300"
                        style={{ width: `${Math.max(14, Math.round(rainRatio * 100))}%` }}
                      />
                    )}
                  </div>
                </div>

                <span
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400 tabular-nums"
                  title={`Wind ${formatWind(pt.windSpeedMs, windUnit)}`}
                >
                  <Navigation
                    className="h-3 w-3 shrink-0 text-cyan-400/80"
                    style={
                      pt.windDirDeg !== null
                        ? { transform: `rotate(${(pt.windDirDeg + 180) % 360}deg)` }
                        : undefined
                    }
                    aria-hidden="true"
                  />
                  {pt.windSpeedMs !== null ? Math.round(convertWindSpeed(pt.windSpeedMs, windUnit)) : '—'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Recharts forecast curve */}
      <div className="p-4 sm:p-5">
        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="tempAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#22D3EE" stopOpacity={0.01} />
                </linearGradient>
                <linearGradient id="windAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="pressureAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={{ stroke: 'rgba(148,163,184,0.15)' }}
                tickLine={false}
                interval="preserveStartEnd"
                minTickGap={36}
              />

              {chartView === 'temp' && (
                <>
                  <YAxis
                    yAxisId="left"
                    tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => `${Math.round(v)}°`}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => `${v}mm`}
                    width={42}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(6, 11, 20, 0.96)',
                      border: '1px solid rgba(148,163,184,0.22)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontFamily: 'JetBrains Mono, monospace',
                      color: '#F1F5F9',
                    }}
                    formatter={(value: unknown, name: unknown) => {
                      const num = typeof value === 'number' ? value : null;
                      if (name === 'temp') return [num !== null ? `${num}°${tempUnit}` : '—', 'Temperature'];
                      if (name === 'dewPoint') return [num !== null ? `${num}°${tempUnit}` : '—', 'Dew Point'];
                      if (name === 'precip') return [num !== null ? `${num.toFixed(2)} mm` : '—', 'Precipitation'];
                      return [String(value ?? '—'), String(name)];
                    }}
                  />
                  <Bar yAxisId="right" dataKey="precip" fill="rgba(56,189,248,0.45)" radius={[2, 2, 0, 0]} maxBarSize={14} />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="temp"
                    stroke="#22D3EE"
                    strokeWidth={2}
                    fill="url(#tempAreaGrad)"
                    dot={false}
                    activeDot={{ r: 4, fill: '#22D3EE', stroke: '#060B14', strokeWidth: 2 }}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="dewPoint"
                    stroke="#64748B"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    dot={false}
                  />
                </>
              )}

              {chartView === 'wind' && (
                <>
                  <YAxis
                    yAxisId="left"
                    tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => `${Math.round(v)}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(6, 11, 20, 0.96)',
                      border: '1px solid rgba(148,163,184,0.22)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontFamily: 'JetBrains Mono, monospace',
                      color: '#F1F5F9',
                    }}
                    formatter={(value: unknown, name: unknown) => {
                      const num = typeof value === 'number' ? value : null;
                      if (name === 'wind') return [num !== null ? `${num} ${windUnit}` : '—', 'Sustained Wind'];
                      if (name === 'gust') return [num !== null ? `${num} ${windUnit}` : '—', 'Wind Gusts'];
                      return [String(value ?? '—'), String(name)];
                    }}
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="wind"
                    stroke="#3B82F6"
                    strokeWidth={2}
                    fill="url(#windAreaGrad)"
                    dot={false}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="gust"
                    stroke="#22D3EE"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    dot={false}
                  />
                </>
              )}

              {chartView === 'atmosphere' && (
                <>
                  <YAxis
                    yAxisId="left"
                    domain={['auto', 'auto']}
                    tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => `${v}%`}
                    width={42}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(6, 11, 20, 0.96)',
                      border: '1px solid rgba(148,163,184,0.22)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontFamily: 'JetBrains Mono, monospace',
                      color: '#F1F5F9',
                    }}
                    formatter={(value: unknown, name: unknown) => {
                      const num = typeof value === 'number' ? value : null;
                      if (name === 'pressure') return [num !== null ? `${num.toFixed(1)} hPa` : '—', 'Sea-Level Pressure'];
                      if (name === 'humidity') return [num !== null ? `${num}%` : '—', 'Relative Humidity'];
                      return [String(value ?? '—'), String(name)];
                    }}
                  />
                  <Area
                    yAxisId="right"
                    type="monotone"
                    dataKey="humidity"
                    stroke="#38BDF8"
                    strokeWidth={1.5}
                    fill="url(#pressureAreaGrad)"
                    dot={false}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="pressure"
                    stroke="#F59E0B"
                    strokeWidth={2}
                    dot={false}
                  />
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Minimal legend matching active chart */}
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-400">
          {chartView === 'temp' && (
            <>
              <span className="inline-flex items-center gap-2">
                <span className="h-0.5 w-4 bg-cyan-400" aria-hidden="true" />
                Temperature (°{tempUnit})
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-0.5 w-4 border-t border-dashed border-slate-400" aria-hidden="true" />
                Dew Point (°{tempUnit})
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm bg-sky-400/55" aria-hidden="true" />
                Precipitation (mm)
              </span>
            </>
          )}
          {chartView === 'wind' && (
            <>
              <span className="inline-flex items-center gap-2">
                <span className="h-0.5 w-4 bg-blue-500" aria-hidden="true" />
                Sustained Wind ({windUnit})
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-0.5 w-4 border-t border-dashed border-cyan-400" aria-hidden="true" />
                Peak Gusts ({windUnit})
              </span>
            </>
          )}
          {chartView === 'atmosphere' && (
            <>
              <span className="inline-flex items-center gap-2">
                <span className="h-0.5 w-4 bg-amber-400" aria-hidden="true" />
                Sea-Level Pressure (hPa)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-0.5 w-4 bg-sky-400" aria-hidden="true" />
                Relative Humidity (%)
              </span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
