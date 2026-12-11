import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Pencil,
  Trash2,
  Undo2,
  AlertTriangle,
  Layers,
  Calendar,
  Cloud,
  Check,
} from 'lucide-react';
import {
  GeoPoint,
  SatelliteAnalysisResult,
  SatelliteMapLayer,
  calculateClientPolygonArea,
} from '@/lib/satellite-client';

interface FarmMapProps {
  center: GeoPoint;
  polygon: GeoPoint[];
  radiusMeters: number;
  mode: 'point' | 'polygon';
  onLocationSelect: (pt: GeoPoint) => void;
  onPolygonChange: (poly: GeoPoint[]) => void;
  analysisResult: SatelliteAnalysisResult | null;
  onPointClick?: (pt: GeoPoint, ndviVal?: number) => void;
  activeLayerType?: SatelliteMapLayer;
  onLayerTypeChange?: (layer: SatelliteMapLayer) => void;
  changeOverlayUrl?: string | null;
  changeOverlayBounds?: [[number, number], [number, number]] | null;
}

const LAYER_CONFIG: Record<
  SatelliteMapLayer,
  {
    shortLabel: string;
    title: string;
    gradient: string;
    stops: [string, string, string];
    subtitle: string;
  }
> = {
  trueColor: {
    shortLabel: 'True RGB',
    title: 'True-Color Surface Reflectance (RGB)',
    gradient: 'from-amber-800 via-emerald-700 to-green-900',
    stops: ['Soil / Bare', 'Moderate Cover', 'Dense Canopy'],
    subtitle: 'Actual B04 / B03 / B02 BOA reflectance',
  },
  ndvi: {
    shortLabel: 'NDVI',
    title: 'NDVI Vegetation Vigor',
    gradient: 'from-rose-600 via-amber-400 via-lime-400 to-emerald-800',
    stops: ['< 0.20 Low', '0.35 Mod', '> 0.70 Dense'],
    subtitle: '(NIR - Red) / (NIR + Red)',
  },
  evi: {
    shortLabel: 'EVI',
    title: 'Enhanced Vegetation Index (EVI)',
    gradient: 'from-rose-600 via-amber-400 via-lime-400 to-emerald-800',
    stops: ['< 0.15 Low', '0.35 Mod', '> 0.55 Dense'],
    subtitle: 'Canopy structure & dense biomass',
  },
  ndwi: {
    shortLabel: 'NDWI',
    title: 'Surface Water Indicator (NDWI)',
    gradient: 'from-amber-700 via-slate-200 to-blue-700',
    stops: ['< -0.15 Dry', '0.00 Neutral', '> 0.15 Wet/Water'],
    subtitle: '(Green - NIR) / (Green + NIR)',
  },
  ndmi: {
    shortLabel: 'NDMI',
    title: 'Canopy Water Indicator (NDMI)',
    gradient: 'from-amber-600 via-yellow-200 via-teal-400 to-blue-700',
    stops: ['< 0.00 Dry', '0.15 Mod', '> 0.35 Hydrated'],
    subtitle: '(NIR - SWIR1) / (NIR + SWIR1)',
  },
  change: {
    shortLabel: 'Change Map',
    title: 'Two-Date NDVI Change Map',
    gradient: 'from-rose-600 via-slate-300 to-emerald-600',
    stops: ['Declined (< -0.05)', 'Stable', 'Improved (> +0.05)'],
    subtitle: 'Pixel-by-pixel NDVI(B) - NDVI(A)',
  },
};

export const FarmMap: React.FC<FarmMapProps> = ({
  center,
  polygon,
  radiusMeters,
  mode,
  onLocationSelect,
  onPolygonChange,
  analysisResult,
  onPointClick,
  activeLayerType = 'ndvi',
  onLayerTypeChange,
  changeOverlayUrl,
  changeOverlayBounds,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  const baseSatelliteRef = useRef<L.TileLayer | null>(null);
  const baseStreetRef = useRef<L.TileLayer | null>(null);
  const farmLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const activeRasterOverlayRef = useRef<L.ImageOverlay | null>(null);
  const stressLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);

  // Refs to avoid stale closure in Leaflet click listener
  const isDrawingRef = useRef(false);
  const polygonRef = useRef<GeoPoint[]>(polygon);
  const onPolygonChangeRef = useRef(onPolygonChange);
  const onLocationSelectRef = useRef(onLocationSelect);
  const analysisRef = useRef(analysisResult);
  const activeLayerRef = useRef<SatelliteMapLayer>(activeLayerType);

  const [activeBase, setActiveBase] = useState<'satellite' | 'street'>('satellite');
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.85);
  const [showStressAreas, setShowStressAreas] = useState<boolean>(true);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [activeTooltip, setActiveTooltip] = useState<{
    x: number;
    y: number;
    val?: number;
    label?: string;
    lat: number;
    lng: number;
  } | null>(null);

  useEffect(() => {
    isDrawingRef.current = isDrawing;
  }, [isDrawing]);

  useEffect(() => {
    polygonRef.current = polygon;
  }, [polygon]);

  useEffect(() => {
    onPolygonChangeRef.current = onPolygonChange;
  }, [onPolygonChange]);

  useEffect(() => {
    onLocationSelectRef.current = onLocationSelect;
  }, [onLocationSelect]);

  useEffect(() => {
    analysisRef.current = analysisResult;
  }, [analysisResult]);

  useEffect(() => {
    activeLayerRef.current = activeLayerType;
  }, [activeLayerType]);

  // Automatically enter drawing mode when switching to polygon mode with < 3 points
  useEffect(() => {
    if (mode === 'polygon' && polygon.length < 3) {
      setIsDrawing(true);
    } else if (mode === 'point') {
      setIsDrawing(false);
    }
  }, [mode]);

  // 1. Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [center.lat, center.lng],
      zoom: 15,
      zoomControl: true,
      attributionControl: false,
    });

    const satLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Esri, Maxar, Earthstar Geographics',
      },
    ).addTo(map);
    baseSatelliteRef.current = satLayer;

    const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: 'OpenStreetMap contributors',
    });
    baseStreetRef.current = streetLayer;

    farmLayerGroupRef.current = L.layerGroup().addTo(map);
    stressLayerGroupRef.current = L.layerGroup().addTo(map);
    markersGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    map.on('click', (e: L.LeafletMouseEvent) => {
      const clickedPt: GeoPoint = {
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      };

      if (isDrawingRef.current) {
        onPolygonChangeRef.current([...polygonRef.current, clickedPt]);
        return;
      }

      onLocationSelectRef.current(clickedPt);

      const res = analysisRef.current;
      if (res && res.dataQuality !== 'UNAVAILABLE') {
        const layer = activeLayerRef.current;
        const val =
          layer === 'evi'
            ? (res.meanEVI ?? res.meanNDVI)
            : layer === 'ndwi'
              ? (res.meanNDWI ?? 0)
              : layer === 'ndmi'
                ? res.meanNDMI
                : res.meanNDVI;
        const label =
          layer === 'evi'
            ? 'Field Mean EVI'
            : layer === 'ndwi'
              ? 'Field Mean NDWI'
              : layer === 'ndmi'
                ? 'Field Mean NDMI'
                : 'Field Mean NDVI';

        setActiveTooltip({
          x: e.containerPoint.x,
          y: e.containerPoint.y,
          lat: clickedPt.lat,
          lng: clickedPt.lng,
          val,
          label,
        });
      }
    });

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // 2. Base layer toggle
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (activeBase === 'satellite') {
      if (baseStreetRef.current && map.hasLayer(baseStreetRef.current)) {
        map.removeLayer(baseStreetRef.current);
      }
      if (baseSatelliteRef.current && !map.hasLayer(baseSatelliteRef.current)) {
        map.addLayer(baseSatelliteRef.current);
      }
    } else {
      if (baseSatelliteRef.current && map.hasLayer(baseSatelliteRef.current)) {
        map.removeLayer(baseSatelliteRef.current);
      }
      if (baseStreetRef.current && !map.hasLayer(baseStreetRef.current)) {
        map.addLayer(baseStreetRef.current);
      }
    }
  }, [activeBase]);

  // 3. Render Farm Boundary & Vertices
  useEffect(() => {
    const map = mapInstanceRef.current;
    const farmGroup = farmLayerGroupRef.current;
    const markersGroup = markersGroupRef.current;
    if (!map || !farmGroup || !markersGroup) return;

    farmGroup.clearLayers();
    markersGroup.clearLayers();

    if (mode === 'polygon' && polygon.length >= 1) {
      const latlngs = polygon.map((p) => [p.lat, p.lng] as [number, number]);

      if (polygon.length >= 3) {
        const polyLayer = L.polygon(latlngs, {
          color: '#176B4D',
          weight: 3,
          opacity: 0.95,
          fillColor: '#10b981',
          fillOpacity: analysisResult ? 0.04 : 0.22,
          dashArray: isDrawing ? '6, 6' : undefined,
        }).addTo(farmGroup);

        if (!isDrawing) {
          const area = calculateClientPolygonArea(polygon);
          polyLayer.bindPopup(
            `<div class="p-1 text-xs">
              <strong class="text-emerald-800 block mb-1">Field Boundary</strong>
              <span>Approx. Area: <strong>${area.hectares} ha</strong> (${area.acres} acres)</span>
            </div>`,
          );
        }
      } else if (polygon.length === 2) {
        L.polyline(latlngs, {
          color: '#176B4D',
          weight: 3,
          dashArray: '6, 6',
        }).addTo(farmGroup);
      }

      polygon.forEach((pt, idx) => {
        const marker = L.circleMarker([pt.lat, pt.lng], {
          radius: isDrawing ? 6.5 : 5,
          color: '#ffffff',
          weight: 2,
          fillColor: '#176B4D',
          fillOpacity: 1,
        }).addTo(markersGroup);

        marker.bindTooltip(`Corner ${idx + 1}`, {
          permanent: false,
          direction: 'top',
        });
      });
    } else {
      L.circle([center.lat, center.lng], {
        radius: radiusMeters,
        color: '#176B4D',
        weight: 2.5,
        opacity: 0.95,
        fillColor: '#10b981',
        fillOpacity: analysisResult ? 0.04 : 0.18,
      }).addTo(farmGroup);

      L.circleMarker([center.lat, center.lng], {
        radius: 7,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#176B4D',
        fillOpacity: 1,
      }).addTo(markersGroup);
    }
  }, [center, polygon, radiusMeters, mode, isDrawing, analysisResult]);

  // 4. Render Real COG Raster Overlay (RGB / NDVI / EVI / NDWI / NDMI / Change)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (activeRasterOverlayRef.current) {
      map.removeLayer(activeRasterOverlayRef.current);
      activeRasterOverlayRef.current = null;
    }

    let targetDataUrl: string | null = null;
    let targetBounds: [[number, number], [number, number]] | null = null;

    if (activeLayerType === 'change' && changeOverlayUrl && changeOverlayBounds) {
      targetDataUrl = changeOverlayUrl;
      targetBounds = changeOverlayBounds;
    } else if (activeLayerType === 'trueColor' && analysisResult?.trueColorOverlay?.dataUrl) {
      targetDataUrl = analysisResult.trueColorOverlay.dataUrl;
      targetBounds = analysisResult.trueColorOverlay.bounds;
    } else if (activeLayerType === 'evi' && analysisResult?.eviOverlay?.dataUrl) {
      targetDataUrl = analysisResult.eviOverlay.dataUrl;
      targetBounds = analysisResult.eviOverlay.bounds;
    } else if (activeLayerType === 'ndwi' && analysisResult?.ndwiOverlay?.dataUrl) {
      targetDataUrl = analysisResult.ndwiOverlay.dataUrl;
      targetBounds = analysisResult.ndwiOverlay.bounds;
    } else if (activeLayerType === 'ndmi' && analysisResult?.ndmiOverlay?.dataUrl) {
      targetDataUrl = analysisResult.ndmiOverlay.dataUrl;
      targetBounds = analysisResult.ndmiOverlay.bounds;
    } else if (analysisResult?.ndviOverlay?.dataUrl) {
      targetDataUrl = analysisResult.ndviOverlay.dataUrl;
      targetBounds = analysisResult.ndviOverlay.bounds;
    }

    if (targetDataUrl && targetBounds) {
      const overlayBounds = L.latLngBounds(targetBounds[0], targetBounds[1]);
      const overlay = L.imageOverlay(targetDataUrl, overlayBounds, {
        opacity: overlayOpacity,
        interactive: true,
      }).addTo(map);

      overlay.on('click', (e: L.LeafletMouseEvent) => {
        if (onPointClick) {
          onPointClick({ lat: e.latlng.lat, lng: e.latlng.lng }, analysisResult?.meanNDVI);
        }
      });

      activeRasterOverlayRef.current = overlay;
      map.fitBounds(overlayBounds, { padding: [36, 36], maxZoom: 17 });
    }
  }, [analysisResult, activeLayerType, changeOverlayUrl, changeOverlayBounds]);

  // 5. Dynamic opacity update
  useEffect(() => {
    if (activeRasterOverlayRef.current) {
      activeRasterOverlayRef.current.setOpacity(overlayOpacity);
    }
  }, [overlayOpacity]);

  // 6. Render Detected Inspection / Stress Zones
  useEffect(() => {
    const map = mapInstanceRef.current;
    const stressGroup = stressLayerGroupRef.current;
    if (!map || !stressGroup) return;

    stressGroup.clearLayers();

    if (showStressAreas && analysisResult?.stressZones && analysisResult.stressZones.length > 0) {
      analysisResult.stressZones.forEach((zone) => {
        const polygonCoords = zone.bounds.map((b) => [b[0], b[1]] as [number, number]);
        const stressPoly = L.polygon(polygonCoords, {
          color: '#dc2626',
          weight: 2,
          dashArray: '5, 5',
          fillColor: '#f87171',
          fillOpacity: 0.25,
        }).addTo(stressGroup);

        stressPoly.bindPopup(`
          <div class="p-1 text-xs">
            <strong class="text-rose-700 block font-bold mb-0.5">${zone.name}</strong>
            <div class="text-[11px] text-slate-700 mb-1">
              Mean NDVI: <strong>${zone.avgNdvi.toFixed(2)}</strong> (${zone.areaPercent}% of field)
            </div>
            <div class="text-[10px] text-slate-500">
              ${zone.advisory}
            </div>
          </div>
        `);
      });
    }
  }, [showStressAreas, analysisResult]);

  // Center on farm coordinates when center prop updates
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (map) {
      map.setView([center.lat, center.lng], map.getZoom() < 13 ? 15 : map.getZoom());
    }
  }, [center.lat, center.lng]);

  const availableLayers: Array<{ key: SatelliteMapLayer; available: boolean }> = [
    { key: 'trueColor', available: Boolean(analysisResult?.trueColorOverlay?.dataUrl) },
    { key: 'ndvi', available: Boolean(analysisResult?.ndviOverlay?.dataUrl) },
    { key: 'evi', available: Boolean(analysisResult?.eviOverlay?.dataUrl) },
    { key: 'ndwi', available: Boolean(analysisResult?.ndwiOverlay?.dataUrl) },
    { key: 'ndmi', available: Boolean(analysisResult?.ndmiOverlay?.dataUrl) },
    { key: 'change', available: Boolean(changeOverlayUrl && changeOverlayBounds) },
  ];

  const legend = LAYER_CONFIG[activeLayerType] || LAYER_CONFIG.ndvi;
  const polyArea = polygon.length >= 3 ? calculateClientPolygonArea(polygon) : null;

  return (
    <div className="w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900">
      {/* TOP MAP BAR: Layer Switcher & Real Observation Metadata */}
      <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1 mr-1">
            <Layers className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>Satellite Layer</span>
          </span>
          {availableLayers.map(({ key, available }) => (
            <button
              key={key}
              type="button"
              disabled={!available}
              onClick={() => onLayerTypeChange && onLayerTypeChange(key)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                activeLayerType === key && available
                  ? 'bg-[#176B4D] text-white shadow-sm'
                  : available
                    ? 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-emerald-500'
                    : 'bg-slate-100 dark:bg-slate-800/40 text-slate-400 dark:text-slate-600 cursor-not-allowed border border-transparent'
              }`}
              data-testid={`map-layer-${key}`}
            >
              {LAYER_CONFIG[key].shortLabel}
            </button>
          ))}
        </div>

        {/* Real Acquisition Metadata (Never labeled "LIVE") */}
        {analysisResult && analysisResult.observationDate && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            <span className="flex items-center gap-1">
              <Calendar className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
              <span>Pass: <strong>{analysisResult.formattedDate}</strong></span>
            </span>
            <span>{analysisResult.platform}</span>
            <span>{analysisResult.spatialResolutionMeters ?? 10}m</span>
            <span className="flex items-center gap-1">
              <Cloud className="w-3 h-3 text-slate-400" />
              <span>{analysisResult.sceneCloudCover}% cloud</span>
            </span>
          </div>
        )}
      </div>

      {/* INTERACTIVE LEAFLET VIEWPORT */}
      <div className="relative w-full bg-slate-900">
        <div ref={mapContainerRef} className="w-full h-[420px] sm:h-[470px] z-0" />

        {/* TOP-LEFT: Base Map + Polygon Boundary Controls */}
        <div className="absolute top-3 left-14 z-[400] flex flex-wrap items-center gap-2">
          <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm rounded-xl p-1 shadow-md border border-slate-200 dark:border-slate-700 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveBase('satellite')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                activeBase === 'satellite'
                  ? 'bg-[#176B4D] text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Satellite
            </button>
            <button
              type="button"
              onClick={() => setActiveBase('street')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                activeBase === 'street'
                  ? 'bg-[#176B4D] text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Street
            </button>
          </div>

          {mode === 'polygon' && (
            <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm rounded-xl p-1.5 shadow-md border border-slate-200 dark:border-slate-700 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsDrawing(!isDrawing)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  isDrawing
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200'
                }`}
              >
                {isDrawing ? <Check className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                <span>
                  {isDrawing
                    ? `Tap map (${polygon.length} pts) · Done`
                    : polygon.length >= 3
                      ? 'Edit Polygon'
                      : 'Draw Boundary'}
                </span>
              </button>

              {polygon.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => onPolygonChange(polygon.slice(0, -1))}
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300"
                    title="Undo last corner"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onPolygonChange([])}
                    className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                    title="Clear boundary"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}

              {polyArea && (
                <span className="px-2 text-[11px] font-mono tabular-nums font-bold text-emerald-800 dark:text-emerald-300">
                  {polyArea.acres} ac
                </span>
              )}
            </div>
          )}
        </div>

        {/* TOP-RIGHT: Stress Zones & Opacity Controls */}
        {analysisResult && analysisResult.dataQuality !== 'UNAVAILABLE' && (
          <div className="absolute top-3 right-3 z-[400] flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={() => setShowStressAreas(!showStressAreas)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold shadow-md border flex items-center gap-1.5 transition-colors ${
                showStressAreas
                  ? 'bg-rose-600 text-white border-rose-500'
                  : 'bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{showStressAreas ? 'Inspection Zones: ON' : 'Inspection Zones: OFF'}</span>
            </button>

            <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm rounded-xl px-3 py-2 shadow-md border border-slate-200 dark:border-slate-700 flex items-center gap-2">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Opacity</span>
              <input
                type="range"
                min="0.1"
                max="1.0"
                step="0.05"
                value={overlayOpacity}
                onChange={(e) => setOverlayOpacity(parseFloat(e.target.value))}
                className="w-20 accent-[#176B4D] cursor-pointer"
              />
              <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 w-8 text-right">
                {Math.round(overlayOpacity * 100)}%
              </span>
            </div>
          </div>
        )}

        {/* BOTTOM-LEFT: Scientific Scale Legend */}
        {analysisResult && analysisResult.dataQuality !== 'UNAVAILABLE' && (
          <div className="absolute bottom-3 left-3 z-[400] bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm rounded-xl p-3 shadow-md border border-slate-200 dark:border-slate-700 w-[265px]">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">
                {legend.title}
              </span>
            </div>
            <div className={`h-2.5 rounded-full w-full bg-gradient-to-r ${legend.gradient}`} />
            <div className="flex justify-between text-[10px] font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-400 mt-1">
              <span>{legend.stops[0]}</span>
              <span>{legend.stops[1]}</span>
              <span>{legend.stops[2]}</span>
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 border-t border-slate-100 dark:border-slate-800 pt-1">
              {legend.subtitle}
            </div>
          </div>
        )}

        {/* CLICK TOOLTIP */}
        {activeTooltip && (
          <div
            className="absolute z-[450] pointer-events-none bg-slate-900/95 text-white px-3 py-1.5 rounded-xl shadow-xl border border-emerald-500/40 text-xs font-mono tabular-nums transform -translate-x-1/2 -translate-y-full mb-2"
            style={{ left: `${activeTooltip.x}px`, top: `${activeTooltip.y}px` }}
          >
            <div className="text-emerald-300 font-bold">
              {activeTooltip.label}: {activeTooltip.val?.toFixed(2)}
            </div>
            <div className="text-[10px] text-slate-400">
              {activeTooltip.lat.toFixed(4)}, {activeTooltip.lng.toFixed(4)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
