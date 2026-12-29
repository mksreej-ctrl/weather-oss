import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Cloud,
  Crosshair,
  Droplets,
  Gauge,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  Thermometer,
  Wind,
} from 'lucide-react';
import { MAP_LAYERS, RADAR_LEGEND, WEATHER_MODELS } from '../config/weather';
import type {
  GeoLocation,
  MapEngineMode,
  MapOverlayLayer,
  RadarTimelineResponse,
  TempUnit,
  WeatherModel,
  WindUnit,
} from '../types/weather';
import { fetchRadarTimeline } from '../services/weatherApi';
import { formatCoordPair } from '../utils/weatherMath';

interface WeatherMapProps {
  location: GeoLocation;
  activeLayer: MapOverlayLayer;
  activeModel: WeatherModel;
  tempUnit: TempUnit;
  windUnit: WindUnit;
  windyMapKey: string | null;
  onChangeLayer: (layer: MapOverlayLayer) => void;
  onPickLocation: (lat: number, lon: number) => void;
}

interface WindyStore {
  set: (key: string, value: unknown) => unknown;
  get: (key: string) => unknown;
  getAllowed?: (key: string) => string[] | undefined;
  on: (key: string, cb: (val: unknown) => void) => void;
}

declare global {
  interface Window {
    windyInit?: (
      options: Record<string, unknown>,
      callback: (windyAPI: {
        map: L.Map;
        store: WindyStore;
        overlays?: Record<string, { setMetric?: (m: string) => void }>;
      }) => void
    ) => void;
  }
}

const LAYER_ICONS: Record<MapOverlayLayer, React.ReactNode> = {
  wind: <Wind className="h-3.5 w-3.5" aria-hidden="true" />,
  rain: <Droplets className="h-3.5 w-3.5" aria-hidden="true" />,
  temp: <Thermometer className="h-3.5 w-3.5" aria-hidden="true" />,
  pressure: <Gauge className="h-3.5 w-3.5" aria-hidden="true" />,
  clouds: <Cloud className="h-3.5 w-3.5" aria-hidden="true" />,
};

const WINDY_SDK_SCRIPT_ID = 'windy-map-forecast-libboot';
const PARTICLES_STORAGE_KEY = 'isobar.windParticles.v1';

function readInitialWindLines(): boolean {
  try {
    return localStorage.getItem(PARTICLES_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

function loadScript(src: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.getElementById(id) as HTMLScriptElement | null;
    if (existing) {
      if (window.windyInit && id === WINDY_SDK_SCRIPT_ID) {
        resolve();
        return;
      }
      if (id !== WINDY_SDK_SCRIPT_ID && (window as unknown as { L?: unknown }).L) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.id = id;
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}

function createPinIcon() {
  return L.divIcon({
    className: 'isobar-map-pin',
    html: `<div style="width:16px;height:16px;border-radius:9999px;background:#22D3EE;border:3px solid #050912;box-shadow:0 0 0 5px rgba(34,211,238,0.28),0 2px 10px rgba(0,0,0,0.65);"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

function applyWindyProduct(store: WindyStore, preferredProduct: string) {
  const allowedProducts =
    typeof store.getAllowed === 'function' ? store.getAllowed('product') : undefined;
  const safeProduct =
    allowedProducts && allowedProducts.length > 0
      ? allowedProducts.includes(preferredProduct)
        ? preferredProduct
        : allowedProducts.includes('gfs')
          ? 'gfs'
          : allowedProducts[0]
      : preferredProduct;
  void Promise.resolve(store.set('product', safeProduct)).catch(() => {
    // ignore unsupported product switch
  });
}

function applyWindyParticles(store: WindyStore, enabled: boolean) {
  void Promise.resolve(store.set('particlesAnim', enabled ? 'on' : 'off')).catch(() => {
    // ignore if key unsupported
  });
}

export function WeatherMap({
  location,
  activeLayer,
  activeModel,
  tempUnit,
  windUnit,
  windyMapKey,
  onChangeLayer,
  onPickLocation,
}: WeatherMapProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [engineMode, setEngineMode] = useState<MapEngineMode>('windy');
  const [zoom, setZoom] = useState(6);
  const [hoverCoords, setHoverCoords] = useState<{ lat: number; lon: number } | null>(null);
  // Default OFF so browsers/GPUs experiencing canvas trail blending glitches never turn the map white
  const [showWindLines, setShowWindLines] = useState<boolean>(() => readInitialWindLines());
  const [sdkError, setSdkError] = useState<string | null>(null);
  const [sdkReady, setSdkReady] = useState(false);

  // RainViewer radar state for Leaflet interactive mode
  const [radar, setRadar] = useState<RadarTimelineResponse | null>(null);
  const [radarIndex, setRadarIndex] = useState(0);
  const [isPlayingRadar, setIsPlayingRadar] = useState(false);
  const [radarError, setRadarError] = useState<string | null>(null);

  const leafletContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const radarTileLayerRef = useRef<L.TileLayer | null>(null);

  const windyContainerRef = useRef<HTMLDivElement | null>(null);
  const windyStoreRef = useRef<WindyStore | null>(null);
  const windyMapRef = useRef<L.Map | null>(null);
  const windyMarkerRef = useRef<L.Marker | null>(null);

  const onPickRef = useRef(onPickLocation);
  useEffect(() => {
    onPickRef.current = onPickLocation;
  }, [onPickLocation]);

  const showWindLinesRef = useRef(showWindLines);
  useEffect(() => {
    showWindLinesRef.current = showWindLines;
    try {
      localStorage.setItem(PARTICLES_STORAGE_KEY, showWindLines ? 'on' : 'off');
    } catch {
      // ignore storage errors
    }
  }, [showWindLines]);

  const activeLayerMeta = useMemo(
    () => MAP_LAYERS.find((l) => l.id === activeLayer) ?? MAP_LAYERS[0],
    [activeLayer]
  );

  const activeModelMeta = useMemo(
    () => WEATHER_MODELS.find((m) => m.id === activeModel) ?? WEATHER_MODELS[0],
    [activeModel]
  );

  const useWindySdk = engineMode === 'windy' && !!windyMapKey && !sdkError;

  // Escape exits fullscreen map
  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  // Resize maps when toggling fullscreen or mode
  useEffect(() => {
    const timer = setTimeout(() => {
      leafletMapRef.current?.invalidateSize();
      windyMapRef.current?.invalidateSize();
    }, 120);
    return () => clearTimeout(timer);
  }, [isFullscreen, engineMode]);

  // Official Windy Map Forecast SDK initialization (supports turning wind particle lines off cleanly)
  useEffect(() => {
    if (!windyMapKey || engineMode !== 'windy') return;
    let cancelled = false;
    setSdkError(null);
    setSdkReady(false);

    const initWindy = async () => {
      try {
        await loadScript('https://unpkg.com/leaflet@1.4.0/dist/leaflet.js', 'windy-leaflet-14');
        await loadScript('https://api.windy.com/assets/map-forecast/libBoot.js', WINDY_SDK_SCRIPT_ID);
        if (cancelled || !window.windyInit || !windyContainerRef.current) return;

        window.windyInit(
          {
            key: windyMapKey,
            verbose: false,
            lat: location.lat,
            lon: location.lon,
            zoom,
          },
          (windyAPI) => {
            if (cancelled) return;
            const { map, store } = windyAPI;
            windyMapRef.current = map;
            windyStoreRef.current = store;

            // Disable particle lines by default to avoid white canvas trail accumulation on affected GPUs
            applyWindyParticles(store, showWindLinesRef.current);
            void Promise.resolve(store.set('overlay', activeLayerMeta.windyOverlay)).catch(() => {
              // ignore unsupported overlay
            });
            applyWindyProduct(store, activeModelMeta.windyPointModel);

            windyMarkerRef.current = L.marker([location.lat, location.lon], {
              icon: createPinIcon(),
            }).addTo(map);

            map.on('click', (ev: L.LeafletMouseEvent) => {
              onPickRef.current(
                Math.round(ev.latlng.lat * 10000) / 10000,
                Math.round(ev.latlng.lng * 10000) / 10000
              );
            });
            map.on('mousemove', (ev: L.LeafletMouseEvent) => {
              setHoverCoords({ lat: ev.latlng.lat, lon: ev.latlng.lng });
            });
            map.on('mouseout', () => setHoverCoords(null));
            map.on('zoomend', () => setZoom(map.getZoom()));

            setSdkReady(true);
          }
        );
      } catch (err) {
        if (!cancelled) {
          setSdkError(
            err instanceof Error
              ? err.message
              : 'Could not initialize Windy Map Forecast API. Verify VITE_WINDY_MAP_API_KEY and domain restrictions.'
          );
        }
      }
    };

    void initWindy();
    return () => {
      cancelled = true;
      windyMapRef.current = null;
      windyStoreRef.current = null;
      windyMarkerRef.current = null;
    };
    // Initialize SDK once per key/engine mode switch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [windyMapKey, engineMode]);

  // Sync Windy SDK overlay, model, particlesAnim, and location changes
  useEffect(() => {
    if (!sdkReady || !windyStoreRef.current) return;
    void Promise.resolve(windyStoreRef.current.set('overlay', activeLayerMeta.windyOverlay)).catch(() => {
      // ignore unsupported overlay
    });
  }, [sdkReady, activeLayerMeta]);

  useEffect(() => {
    if (!sdkReady || !windyStoreRef.current) return;
    applyWindyProduct(windyStoreRef.current, activeModelMeta.windyPointModel);
  }, [sdkReady, activeModelMeta]);

  useEffect(() => {
    if (!sdkReady || !windyStoreRef.current) return;
    applyWindyParticles(windyStoreRef.current, showWindLines);
  }, [sdkReady, showWindLines]);

  useEffect(() => {
    if (!sdkReady || !windyMapRef.current) return;
    windyMapRef.current.setView([location.lat, location.lon], windyMapRef.current.getZoom(), { animate: true });
    windyMarkerRef.current?.setLatLng([location.lat, location.lon]);
  }, [sdkReady, location.lat, location.lon]);

  // Fetch RainViewer live radar frames when Radar & Picker mode is active
  useEffect(() => {
    if (engineMode !== 'radar') return;
    const controller = new AbortController();
    setRadarError(null);
    fetchRadarTimeline(controller.signal)
      .then((data) => {
        setRadar(data);
        const allFrames = [...data.past, ...data.nowcast];
        if (allFrames.length > 0) {
          setRadarIndex(Math.max(0, data.past.length - 1));
        }
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setRadarError(err instanceof Error ? err.message : 'Unable to load live radar frames.');
        }
      });
    return () => controller.abort();
  }, [engineMode]);

  const radarFrames = useMemo(
    () => (radar ? [...radar.past, ...radar.nowcast] : []),
    [radar]
  );

  // Playback timer for radar timeline
  useEffect(() => {
    if (!isPlayingRadar || engineMode !== 'radar' || radarFrames.length === 0) return;
    const timer = window.setInterval(() => {
      setRadarIndex((prev) => (prev + 1) % radarFrames.length);
    }, 650);
    return () => window.clearInterval(timer);
  }, [isPlayingRadar, engineMode, radarFrames.length]);

  // Initialize Leaflet Interactive Radar Map
  useEffect(() => {
    if (engineMode !== 'radar' || !leafletContainerRef.current) return;

    const map = L.map(leafletContainerRef.current, {
      center: [location.lat, location.lon],
      zoom,
      zoomControl: false,
      minZoom: 2,
      maxZoom: 12,
      worldCopyJump: true,
    });

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri &middot; Radar: RainViewer',
        maxZoom: 16,
      }
    ).addTo(map);

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 16,
        opacity: 0.85,
      }
    ).addTo(map);

    const marker = L.marker([location.lat, location.lon], {
      icon: createPinIcon(),
      title: location.name,
    }).addTo(map);

    map.on('click', (ev: L.LeafletMouseEvent) => {
      onPickRef.current(
        Math.round(ev.latlng.lat * 10000) / 10000,
        Math.round(ev.latlng.lng * 10000) / 10000
      );
    });
    map.on('mousemove', (ev: L.LeafletMouseEvent) => {
      setHoverCoords({ lat: ev.latlng.lat, lon: ev.latlng.lng });
    });
    map.on('mouseout', () => setHoverCoords(null));
    map.on('zoomend', () => setZoom(map.getZoom()));

    leafletMapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      leafletMapRef.current = null;
      markerRef.current = null;
      radarTileLayerRef.current = null;
    };
    // Mount once per switch to Radar mode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineMode]);

  // Sync Leaflet view + marker when location updates
  useEffect(() => {
    if (engineMode !== 'radar' || !leafletMapRef.current) return;
    leafletMapRef.current.setView([location.lat, location.lon], leafletMapRef.current.getZoom(), {
      animate: true,
    });
    markerRef.current?.setLatLng([location.lat, location.lon]);
  }, [engineMode, location.lat, location.lon]);

  // Sync RainViewer tile layer with active timeline frame
  useEffect(() => {
    if (engineMode !== 'radar' || !leafletMapRef.current || !radar || radarFrames.length === 0) return;
    const frame = radarFrames[radarIndex];
    if (!frame) return;
    const tileUrl = `${radar.host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`;

    if (radarTileLayerRef.current) {
      radarTileLayerRef.current.setUrl(tileUrl);
    } else {
      radarTileLayerRef.current = L.tileLayer(tileUrl, {
        opacity: 0.7,
        zIndex: 20,
        maxZoom: 12,
        tileSize: 256,
      }).addTo(leafletMapRef.current);
    }
  }, [engineMode, radar, radarFrames, radarIndex]);

  const handleZoomIn = useCallback(() => {
    if (engineMode === 'radar') leafletMapRef.current?.zoomIn();
    else if (useWindySdk) windyMapRef.current?.zoomIn();
  }, [engineMode, useWindySdk]);

  const handleZoomOut = useCallback(() => {
    if (engineMode === 'radar') leafletMapRef.current?.zoomOut();
    else if (useWindySdk) windyMapRef.current?.zoomOut();
  }, [engineMode, useWindySdk]);

  const handleRecenter = useCallback(() => {
    if (engineMode === 'radar') {
      leafletMapRef.current?.setView([location.lat, location.lon], Math.max(6, zoom), { animate: true });
    } else if (useWindySdk) {
      windyMapRef.current?.setView([location.lat, location.lon], Math.max(6, zoom), { animate: true });
    }
  }, [engineMode, useWindySdk, location.lat, location.lon, zoom]);

  // Official Windy v41 embed fallback (with detailLat & detailLon always supplied to avoid picker NaN errors)
  const windyEmbedUrl = useMemo(() => {
    const metricWind = windUnit === 'm/s' ? 'm/s' : windUnit === 'kt' ? 'kt' : windUnit === 'mph' ? 'mph' : 'km/h';
    const metricTemp = tempUnit === 'F' ? '°F' : '°C';
    const params = new URLSearchParams({
      type: 'map',
      location: 'coordinates',
      metricRain: 'mm',
      metricTemp,
      metricWind,
      zoom: String(zoom),
      overlay: activeLayerMeta.windyOverlay,
      product: activeModelMeta.windyEmbedModel,
      level: 'surface',
      lat: location.lat.toFixed(4),
      lon: location.lon.toFixed(4),
      detailLat: location.lat.toFixed(4),
      detailLon: location.lon.toFixed(4),
      marker: 'true',
      message: 'false',
      pressure: activeLayer === 'pressure' ? 'true' : 'false',
      calendar: 'now',
    });
    return `https://embed.windy.com/embed.html?${params.toString()}`;
  }, [location.lat, location.lon, zoom, activeLayer, activeLayerMeta, activeModelMeta, tempUnit, windUnit]);

  const activeFrame = radarFrames[radarIndex];
  const activeFrameLabel = activeFrame
    ? new Intl.DateTimeFormat('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(activeFrame.time * 1000)) + (radar && radarIndex >= radar.past.length ? ' (Nowcast)' : '')
    : '—';

  const showWindyEmbed = engineMode === 'windy' && !useWindySdk;

  return (
    <section
      id="map"
      aria-label="Interactive global weather map"
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-[#050912] p-3 sm:p-4'
          : 'panel-surface rounded-2xl overflow-hidden flex flex-col'
      }
    >
      {/* Top map toolbar */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3 border-b border-slate-400/12 px-4 sm:px-5 py-3">
        <div className="flex items-center justify-between gap-2 sm:justify-start sm:gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100 whitespace-nowrap">
            <Layers className="h-4 w-4 text-cyan-400 shrink-0" aria-hidden="true" />
            <span>Global Weather Map</span>
          </div>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            aria-label={isFullscreen ? 'Exit fullscreen map' : 'Open fullscreen map'}
            className="inline-flex sm:hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-400/15 bg-slate-950/60 text-slate-300 transition-colors hover:border-cyan-400/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>

          <div
            role="group"
            aria-label="Map view mode"
            className="hidden sm:inline-flex items-center rounded-lg border border-slate-400/15 bg-slate-950/60 p-0.5"
          >
            <button
              type="button"
              onClick={() => setEngineMode('windy')}
              aria-pressed={engineMode === 'windy'}
              className={`h-8 rounded-md px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                engineMode === 'windy'
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Windy Layers
            </button>
            <button
              type="button"
              onClick={() => setEngineMode('radar')}
              aria-pressed={engineMode === 'radar'}
              className={`h-8 rounded-md px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                engineMode === 'radar'
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Radar &amp; Picker
            </button>
          </div>
        </div>

        {/* Mobile mode toggle row */}
        <div
          role="group"
          aria-label="Map view mode"
          className="inline-flex sm:hidden w-fit items-center rounded-lg border border-slate-400/15 bg-slate-950/60 p-0.5"
        >
          <button
            type="button"
            onClick={() => setEngineMode('windy')}
            aria-pressed={engineMode === 'windy'}
            className={`h-7 rounded-md px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              engineMode === 'windy'
                ? 'bg-cyan-500/20 text-cyan-200'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Windy Layers
          </button>
          <button
            type="button"
            onClick={() => setEngineMode('radar')}
            aria-pressed={engineMode === 'radar'}
            className={`h-7 rounded-md px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              engineMode === 'radar'
                ? 'bg-cyan-500/20 text-cyan-200'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Radar &amp; Picker
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {engineMode === 'windy' && (
            <div
              role="group"
              aria-label="Weather overlay layer"
              className="slim-scroll flex flex-nowrap sm:flex-wrap items-center overflow-x-auto max-w-full rounded-lg border border-slate-400/15 bg-slate-950/60 p-0.5"
            >
              {MAP_LAYERS.map((layer) => {
                const selected = activeLayer === layer.id;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => onChangeLayer(layer.id)}
                    aria-pressed={selected}
                    className={`inline-flex h-7 sm:h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-blue-500/28 text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {LAYER_ICONS[layer.id]}
                    <span>{layer.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}

          {useWindySdk && (
            <button
              type="button"
              onClick={() => setShowWindLines((v) => !v)}
              aria-pressed={showWindLines}
              title="Toggle animated wind streamline particles (disable if trails appear washed out)"
              className={`inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                showWindLines
                  ? 'border-cyan-400/45 bg-cyan-500/18 text-cyan-200'
                  : 'border-slate-400/15 bg-slate-950/60 text-slate-300 hover:border-cyan-400/35 hover:text-white'
              }`}
            >
              <Wind className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showWindLines ? 'Wind Lines: On' : 'Wind Lines: Off'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            aria-label={isFullscreen ? 'Exit fullscreen map' : 'Open fullscreen map'}
            className="hidden sm:inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-400/15 bg-slate-950/60 text-slate-300 transition-colors hover:border-cyan-400/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* SDK error banner if configured Windy Map API key failed to boot */}
      {sdkError && engineMode === 'windy' && (
        <div className="border-b border-amber-400/20 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
          Windy Map Forecast SDK notice: {sdkError} Showing official Windy live embed instead.
        </div>
      )}

      {/* Map viewport stage */}
      <div
        data-testid="weather-map-stage"
        className={`relative w-full bg-[#050912] ${
          isFullscreen ? 'flex-1 min-h-0' : 'h-[480px] sm:h-[540px] lg:h-[580px]'
        }`}
      >
        {engineMode === 'windy' ? (
          showWindyEmbed ? (
            <iframe
              key={`${activeLayer}-${activeModel}-${tempUnit}-${windUnit}-${location.lat.toFixed(2)}-${location.lon.toFixed(2)}`}
              title="Windy Interactive Global Weather Map"
              src={windyEmbedUrl}
              className="h-full w-full border-0"
              loading="lazy"
              allow="geolocation"
              referrerPolicy="no-referrer-when-downgrade"
            />
          ) : (
            <div ref={windyContainerRef} id="windy" className="h-full w-full cursor-crosshair" />
          )
        ) : (
          <div ref={leafletContainerRef} className="h-full w-full cursor-crosshair" />
        )}

        {/* Map zoom & recenter controls (Radar & Picker and Windy SDK modes) */}
        {!showWindyEmbed && (
          <div className="absolute right-3 top-3 z-[400] flex flex-col gap-1.5">
            <button
              type="button"
              onClick={handleZoomIn}
              aria-label="Zoom in map"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-400/25 bg-[#050912]/88 text-slate-200 backdrop-blur-sm transition-colors hover:border-cyan-400/60 hover:text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              aria-label="Zoom out map"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-400/25 bg-[#050912]/88 text-slate-200 backdrop-blur-sm transition-colors hover:border-cyan-400/60 hover:text-white cursor-pointer"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleRecenter}
              aria-label="Recenter map on selected location"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-400/25 bg-[#050912]/88 text-cyan-300 backdrop-blur-sm transition-colors hover:border-cyan-400/60 hover:text-white cursor-pointer"
            >
              <Crosshair className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Live cursor coordinate readout */}
        {!showWindyEmbed && (
          <div className="pointer-events-none absolute left-3 top-3 z-[400] rounded-lg border border-slate-400/20 bg-[#050912]/88 px-3 py-1.5 font-mono text-xs text-slate-200 backdrop-blur-sm tabular-nums">
            {hoverCoords
              ? formatCoordPair(hoverCoords.lat, hoverCoords.lon)
              : 'Click anywhere on map to update forecast'}
          </div>
        )}

        {/* Radar error message */}
        {engineMode === 'radar' && radarError && (
          <div className="absolute bottom-14 left-3 z-[400] rounded-lg border border-amber-400/30 bg-[#050912]/90 px-3 py-2 text-xs text-amber-200">
            {radarError}
          </div>
        )}

        {/* Radar timeline scrubber */}
        {engineMode === 'radar' && radarFrames.length > 0 && (
          <div className="absolute bottom-4 left-3 right-3 sm:right-auto sm:w-[400px] z-[400] flex items-center gap-3 rounded-lg border border-slate-400/20 bg-[#050912]/92 px-3 py-2 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setIsPlayingRadar((p) => !p)}
              aria-label={isPlayingRadar ? 'Pause radar animation' : 'Play radar animation'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-cyan-500/20 text-cyan-200 transition-colors hover:bg-cyan-500/30 cursor-pointer"
            >
              {isPlayingRadar ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <input
              type="range"
              min={0}
              max={radarFrames.length - 1}
              value={radarIndex}
              onChange={(e) => {
                setIsPlayingRadar(false);
                setRadarIndex(Number(e.target.value));
              }}
              aria-label="Radar forecast frame"
              className="h-1.5 flex-1 cursor-pointer accent-cyan-400"
            />
            <span className="shrink-0 font-mono text-xs text-slate-200 tabular-nums">
              {activeFrameLabel}
            </span>
          </div>
        )}
      </div>

      {/* Footer status & calibrated legend bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-400/12 px-4 sm:px-5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-medium text-slate-200 whitespace-nowrap">
            {engineMode === 'radar' ? 'Precipitation Radar' : activeLayerMeta.label}
          </span>
          <span aria-hidden="true" className="text-slate-600 hidden md:inline">·</span>
          <span className="hidden md:inline text-slate-400">
            {engineMode === 'radar'
              ? 'Live RainViewer reflectivity & nowcast tiles'
              : useWindySdk
                ? showWindLines
                  ? `${activeLayerMeta.description}`
                  : 'Animated wind lines disabled for crisp color visibility'
                : activeLayerMeta.description}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex flex-col gap-1 w-44 sm:w-56">
            <div
              className="h-2 w-full rounded-full border border-slate-400/20"
              style={{
                background:
                  engineMode === 'radar' ? RADAR_LEGEND.legendGradient : activeLayerMeta.legendGradient,
              }}
              aria-hidden="true"
            />
            <div className="flex items-center justify-between font-mono text-[10px] text-slate-400 tabular-nums">
              {(engineMode === 'radar' ? RADAR_LEGEND.ticks : activeLayerMeta.ticks).map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
          </div>
          <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap">
            {engineMode === 'radar' ? RADAR_LEGEND.unitLabel : activeLayerMeta.unitLabel}
          </span>
        </div>
      </div>
    </section>
  );
}
