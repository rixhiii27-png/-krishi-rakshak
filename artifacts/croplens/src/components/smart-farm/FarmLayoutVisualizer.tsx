import { lazy, Suspense, useState } from 'react';
import {
  ArrowUpRight,
  Box,
  Info,
  Layers,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { Link } from 'wouter';
import { useI18n } from '@/components/i18n-context';
import type {
  FarmLayoutZone,
  FarmProfile,
  FarmZoneType,
  IrrigationMethod,
} from '@/lib/smart-farm-types';

const LazyThreeFarmCanvas = lazy(() => import('./ThreeFarmCanvas'));

interface FarmLayoutVisualizerProps {
  profile: FarmProfile;
  onUpdateZones: (zones: FarmLayoutZone[]) => Promise<void>;
}

const ZONE_COLORS: Record<FarmZoneType, string> = {
  crop: '#22c55e',
  orchard: '#15803d',
  greenhouse: '#14b8a6',
  water_storage: '#0ea5e9',
  nursery: '#0d9488',
  path: '#a8a29e',
};

export function FarmLayoutVisualizer({
  profile,
  onUpdateZones,
}: FarmLayoutVisualizerProps) {
  const { t } = useI18n();
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(
    profile.layoutZones?.[0]?.id || null,
  );

  // Add Zone form
  const [zoneName, setZoneName] = useState('');
  const [zoneType, setZoneType] = useState<FarmZoneType>('crop');
  const [cropName, setCropName] = useState('');
  const [irrigationType, setIrrigationType] = useState<IrrigationMethod>('drip');
  const [areaAcres, setAreaAcres] = useState('0.5');

  const zones = profile.layoutZones || [];
  const selectedZone = zones.find((z) => z.id === selectedZoneId) || null;

  const handleAddZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneName.trim()) return;
    // Place new zone cleanly without overflowing parcel bounds
    const idx = zones.length;
    const col = idx % 3;
    const row = Math.floor(idx / 3) % 3;
    const nextZone: FarmLayoutZone = {
      id: `z_${Date.now()}`,
      name: zoneName.trim().slice(0, 60),
      zoneType,
      cropName: cropName.trim() || undefined,
      irrigationType: zoneType === 'crop' || zoneType === 'greenhouse' || zoneType === 'orchard' || zoneType === 'nursery' ? irrigationType : undefined,
      x: Math.min(72, 6 + col * 30),
      y: Math.min(72, 8 + row * 30),
      width: 26,
      height: 24,
      areaAcres: Math.max(0.05, Number(areaAcres) || 0.5),
      color: ZONE_COLORS[zoneType],
    };
    const nextList = [...zones, nextZone];
    await onUpdateZones(nextList);
    setSelectedZoneId(nextZone.id);
    setZoneName('');
    setCropName('');
  };

  const handleDeleteZone = async (id: string) => {
    const remaining = zones.filter((z) => z.id !== id);
    await onUpdateZones(remaining);
    if (selectedZoneId === id) {
      setSelectedZoneId(remaining[0]?.id || null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {t('sf.farm3d.eyebrow' as never) || 'Module 14 · Farm Layout & Optional 3D Visualization'}
            </div>
            <h2 className="mt-0.5 text-xl font-bold text-stone-900">
              Interactive Schematic Farm Map ({profile.farmName})
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Plan crop zones, drip/sprinkler sections, water storage ponds, polyhouses, and access paths.
            </p>
          </div>

          {/* 2D vs 3D Switch + EcoFarm X CAD Studio Link */}
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/ecofarm-x"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-teal-300 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-900 hover:bg-teal-100 transition-colors"
            >
              <Box className="h-3.5 w-3.5 text-teal-700" />
              <span>Open EcoFarm X 2D/3D CAD</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-teal-700" />
            </Link>
            <div className="inline-flex rounded-xl border border-stone-200 bg-stone-50 p-1">
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === '2d'
                    ? 'bg-white text-emerald-800 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5" /> 2D Farm Map
              </button>
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === '3d'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Box className="h-3.5 w-3.5" /> 3D Farm View
              </button>
            </div>
          </div>
        </div>

        {/* Honest Schematic Disclaimer */}
        <div className="flex items-start gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs text-stone-700">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" />
          <span>
            <strong>Schematic Farm Layout Model — Not a Real-Time Satellite Image.</strong> This view visualizes your entered farm zones, crop blocks, irrigation type, and water storage for planning. Use the Satellite Monitoring tab for real Copernicus Sentinel-2 imagery.
          </span>
        </div>

        {/* Canvas / SVG Viewport */}
        {viewMode === '2d' ? (
          <div className="overflow-hidden rounded-xl border border-stone-200 bg-[#f5f2ea] p-3">
            <svg
              viewBox="0 0 100 100"
              className="mx-auto block h-[380px] w-full max-w-3xl rounded-lg border border-stone-300 bg-[#e8dcc2]"
              role="img"
              aria-label={`2D schematic farm layout of ${profile.farmName}`}
            >
              {/* Subtle parcel grid */}
              {[20, 40, 60, 80].map((v) => (
                <g key={v} stroke="#cbbba0" strokeWidth="0.25" strokeDasharray="1,1">
                  <line x1={v} y1="0" x2={v} y2="100" />
                  <line x1="0" y1={v} x2="100" y2={v} />
                </g>
              ))}

              {zones.map((z) => {
                const isSelected = z.id === selectedZoneId;
                const fill = z.color || ZONE_COLORS[z.zoneType] || '#22c55e';
                return (
                  <g
                    key={z.id}
                    onClick={() => setSelectedZoneId(z.id)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={z.x}
                      y={z.y}
                      width={z.width}
                      height={z.height}
                      rx="1.6"
                      fill={fill}
                      fillOpacity={z.zoneType === 'path' ? 0.6 : 0.78}
                      stroke={isSelected ? '#064e3b' : '#ffffff'}
                      strokeWidth={isSelected ? 1.1 : 0.45}
                    />
                    <text
                      x={z.x + z.width / 2}
                      y={z.y + z.height / 2 - 1}
                      textAnchor="middle"
                      fontSize="3.1"
                      fontWeight="700"
                      fill="#ffffff"
                    >
                      {z.name.slice(0, 18)}
                    </text>
                    <text
                      x={z.x + z.width / 2}
                      y={z.y + z.height / 2 + 3.2}
                      textAnchor="middle"
                      fontSize="2.4"
                      fill="#f5f5f4"
                    >
                      {z.cropName || z.zoneType.replace('_', ' ')}
                      {z.areaAcres > 0 ? ` · ${z.areaAcres}ac` : ''}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="flex h-[420px] items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-sm text-stone-600">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-700" />
                Loading 3D Farm Layout Engine...
              </div>
            }
          >
            <LazyThreeFarmCanvas
              farmName={profile.farmName}
              areaAcres={profile.areaAcres}
              zones={zones}
              selectedZoneId={selectedZoneId}
              onSelectZone={setSelectedZoneId}
            />
          </Suspense>
        )}

        {/* Selected Zone Inspector + Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
          {selectedZone ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-700">
              <span className="font-bold text-stone-900">{selectedZone.name}</span>
              <span>·</span>
              <span className="capitalize">{selectedZone.zoneType.replace('_', ' ')}</span>
              {selectedZone.cropName && (
                <>
                  <span>·</span>
                  <span>Crop: {selectedZone.cropName}</span>
                </>
              )}
              {selectedZone.irrigationType && (
                <>
                  <span>·</span>
                  <span className="capitalize">{selectedZone.irrigationType} irrigation</span>
                </>
              )}
              <span className="tabular-nums">· {selectedZone.areaAcres} acres</span>
              <button
                type="button"
                onClick={() => handleDeleteZone(selectedZone.id)}
                className="ml-2 inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3 w-3" /> Delete Zone
              </button>
            </div>
          ) : (
            <span className="text-xs text-stone-500">Click any zone on the map to inspect details.</span>
          )}
        </div>
      </section>

      {/* Add Farm Zone Form */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-stone-900 mb-3">
          <Plus className="h-4 w-4 text-emerald-700" /> Add Farm Zone / Structure
        </h3>
        <form onSubmit={handleAddZone} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="text"
            required
            value={zoneName}
            onChange={(e) => setZoneName(e.target.value)}
            placeholder="Zone Name (e.g., South Orchard)"
            className="rounded-xl border border-stone-300 px-3 py-2 text-sm lg:col-span-2"
          />
          <select
            value={zoneType}
            onChange={(e) => setZoneType(e.target.value as FarmZoneType)}
            className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
          >
            <option value="crop">Crop Plot</option>
            <option value="orchard">Orchard / Fruit Block</option>
            <option value="greenhouse">Polyhouse / Greenhouse</option>
            <option value="nursery">Seedling Nursery</option>
            <option value="water_storage">Farm Pond / Water Tank</option>
            <option value="path">Access Path / Bund</option>
          </select>
          <input
            type="text"
            value={cropName}
            onChange={(e) => setCropName(e.target.value)}
            placeholder="Crop (Optional)"
            className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <select
            value={irrigationType}
            onChange={(e) => setIrrigationType(e.target.value as IrrigationMethod)}
            className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
          >
            <option value="drip">Drip</option>
            <option value="sprinkler">Sprinkler</option>
            <option value="surface">Surface</option>
            <option value="manual">Manual</option>
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              step="0.1"
              min="0.05"
              value={areaAcres}
              onChange={(e) => setAreaAcres(e.target.value)}
              placeholder="Acres"
              className="w-20 rounded-xl border border-stone-300 px-2.5 py-2 text-sm tabular-nums"
            />
            <button
              type="submit"
              className="flex-1 whitespace-nowrap rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Add
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
