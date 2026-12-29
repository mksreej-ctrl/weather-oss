import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
  Wind,
} from 'lucide-react';
import type { WeatherConditionId } from '../types/weather';

interface WeatherIconProps {
  condition: WeatherConditionId;
  className?: string;
  strokeWidth?: number;
}

export function WeatherIcon({ condition, className = 'h-5 w-5', strokeWidth = 1.75 }: WeatherIconProps) {
  switch (condition) {
    case 'clear-day':
      return <Sun className={`${className} text-amber-300`} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'clear-night':
      return <Moon className={`${className} text-slate-300`} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'partly-cloudy-day':
      return <CloudSun className={`${className} text-sky-300`} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'partly-cloudy-night':
      return <CloudMoon className={`${className} text-slate-300`} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'cloudy':
      return <Cloud className={`${className} text-slate-300`} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'fog':
      return <CloudFog className={`${className} text-slate-400`} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'drizzle':
      return <CloudDrizzle className={`${className} text-cyan-300`} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'rain':
      return <CloudRain className={`${className} text-sky-400`} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'heavy-rain':
      return <CloudRain className={`${className} text-blue-400`} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'snow':
      return <CloudSnow className={`${className} text-indigo-200`} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'thunderstorm':
      return <CloudLightning className={`${className} text-amber-400`} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'windy':
      return <Wind className={`${className} text-cyan-300`} strokeWidth={strokeWidth} aria-hidden="true" />;
    default:
      return <Cloud className={`${className} text-slate-300`} strokeWidth={strokeWidth} aria-hidden="true" />;
  }
}
