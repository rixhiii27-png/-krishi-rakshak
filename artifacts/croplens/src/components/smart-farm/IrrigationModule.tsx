import { useState } from 'react';
import {
  CloudRain,
  Droplets,
  Gauge,
  Info,
  Plus,
  Trash2,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import type {
  FarmCrop,
  FarmProfile,
  IrrigationMethod,
  IrrigationRecord,
} from '@/lib/smart-farm-types';
import {
  computeSmartIrrigationAdvisory,
  type IrrigationAdvisory,
} from '@/lib/smart-farm-agronomy';
import type { WeatherForecast } from '@/lib/weather-service';

interface IrrigationModuleProps {
  profile: FarmProfile;
  activeCrop: FarmCrop | null;
  weather: WeatherForecast | null;
  records: IrrigationRecord[];
  onAddRecord: (input: {
    farmCropId: string;
    date: string;
    method: 'drip' | 'sprinkler' | 'surface' | 'manual';
    durationMinutes: number;
    estimatedLiters: number;
    soilMoistureReading?: number;
    notes: string;
  }) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
}

export function IrrigationModule({
  profile,
  activeCrop,
  weather,
  records,
  onAddRecord,
  onDeleteRecord,
}: IrrigationModuleProps) {
  const { t, formatNumber, formatDate } = useI18n();

  const [methodOverride, setMethodOverride] = useState<IrrigationMethod>(
    profile.irrigationType || 'drip',
  );
  const [sensorMoistureInput, setSensorMoistureInput] = useState<string>('');

  // Log form state
  const [logDate, setLogDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [logMethod, setLogMethod] = useState<'drip' | 'sprinkler' | 'surface' | 'manual'>(
    profile.irrigationType === 'rainfed' ? 'manual' : profile.irrigationType || 'drip',
  );
  const [durationMinutes, setDurationMinutes] = useState('45');
  const [estimatedLiters, setEstimatedLiters] = useState('12000');
  const [logMoisture, setLogMoisture] = useState('');
  const [logNotes, setLogNotes] = useState('');

  const cropRecords = records.filter((r) => !activeCrop || r.farmCropId === activeCrop.id);
  const latestLoggedMoisture = cropRecords.find(
    (r) => typeof r.soilMoistureReading === 'number',
  )?.soilMoistureReading;

  const parsedSensor =
    sensorMoistureInput.trim() !== ''
      ? Math.max(0, Math.min(100, Number(sensorMoistureInput)))
      : latestLoggedMoisture ?? null;

  const advisory: IrrigationAdvisory = computeSmartIrrigationAdvisory({
    crop: activeCrop,
    areaAcres: activeCrop?.areaAcres || profile.areaAcres,
    soilType: profile.soilType,
    method: methodOverride,
    weather,
    latestSoilMoistureSensor: Number.isFinite(parsedSensor as number) ? parsedSensor : null,
    lastIrrigationDate: cropRecords[0]?.date || null,
  });

  const handleLogIrrigation = async (e: React.FormEvent) => {
    e.preventDefault();
    await onAddRecord({
      farmCropId: activeCrop?.id || 'crop_primary',
      date: logDate,
      method: logMethod,
      durationMinutes: Math.max(1, parseInt(durationMinutes, 10) || 30),
      estimatedLiters: Math.max(0, parseInt(estimatedLiters, 10) || 0),
      soilMoistureReading:
        logMoisture.trim() !== '' ? Math.max(0, Math.min(100, Number(logMoisture))) : undefined,
      notes: logNotes.trim(),
    });
    setLogNotes('');
  };

  const actionTone =
    advisory.recommendedAction === 'delay_for_rain'
      ? 'border-sky-200 bg-sky-50/70 text-sky-900'
      : advisory.recommendedAction === 'irrigate_today'
        ? 'border-amber-200 bg-amber-50/70 text-amber-900'
        : 'border-emerald-200 bg-emerald-50/60 text-emerald-900';

  return (
    <div className="space-y-6">
      {/* Live Irrigation Decision Banner */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {t('sf.irrigation.eyebrow' as never) || 'Module 3 · Smart Irrigation Intelligence'}
            </div>
            <h2 className="mt-0.5 text-xl font-bold text-stone-900">
              {t('sf.irrigation.title' as never) || 'Weather & Stage-Based Watering Advisor'}
            </h2>
          </div>

          <span className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700">
            Source:{' '}
            {advisory.dataSourceMode === 'sensor_assisted'
              ? 'Soil Moisture Reading + Weather Model'
              : 'Weather-Model Estimate (No Live Sensor)'}
          </span>
        </div>

        {/* Method & Optional Soil Moisture Input Controls */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block">
            <span className="text-xs font-semibold text-stone-700">Irrigation System Mode</span>
            <select
              value={methodOverride}
              onChange={(e) => setMethodOverride(e.target.value as IrrigationMethod)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
            >
              <option value="drip">Drip Irrigation (~90% efficiency)</option>
              <option value="sprinkler">Sprinkler (~75% efficiency)</option>
              <option value="surface">Surface / Furrow (~55% efficiency)</option>
              <option value="manual">Manual Watering (~65% efficiency)</option>
              <option value="rainfed">Rainfed</option>
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-stone-700">
              Optional Manual / Meter Soil Moisture (%)
            </span>
            <div className="mt-1 relative">
              <Gauge className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={sensorMoistureInput}
                onChange={(e) => setSensorMoistureInput(e.target.value)}
                placeholder={
                  latestLoggedMoisture !== undefined
                    ? `Latest logged: ${latestLoggedMoisture}%`
                    : 'Leave blank for weather estimate'
                }
                className="w-full rounded-xl border border-stone-300 pl-9 pr-3 py-2 text-sm tabular-nums"
              />
            </div>
          </label>

          <div className="flex flex-col justify-end rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-xs text-stone-600">
            <div className="font-semibold text-stone-800">Active Crop &amp; Area</div>
            <div className="tabular-nums">
              {activeCrop?.cropName || 'Farm Default'} ·{' '}
              {formatNumber(activeCrop?.areaAcres || profile.areaAcres, { maximumFractionDigits: 2 })} Acres ·{' '}
              {profile.soilType}
            </div>
          </div>
        </div>

        {/* Decision Summary */}
        <div className={`rounded-xl border p-4 ${actionTone}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-base">
              {advisory.recommendedAction === 'delay_for_rain' ? (
                <CloudRain className="h-5 w-5" />
              ) : (
                <Droplets className="h-5 w-5" />
              )}
              <span>{advisory.summaryTitle}</span>
            </div>
            <span className="text-xs font-semibold tabular-nums">
              Suggested Next Date: {formatDate(advisory.nextSuggestedDate)}
            </span>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed">{advisory.explanation}</p>
        </div>

        {/* Quantitative Metrics Grid */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="rounded-xl border border-stone-200 p-3.5">
            <div className="text-xs text-stone-500">Est. Volume / Cycle</div>
            <div className="mt-1 text-lg font-bold tabular-nums text-stone-900">
              {formatNumber(advisory.totalEstimatedLiters)} L
            </div>
            <div className="text-[11px] text-stone-500 tabular-nums">
              {formatNumber(advisory.estimatedLitersPerAcre)} L/acre
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 p-3.5">
            <div className="text-xs text-stone-500">Recommended Interval</div>
            <div className="mt-1 text-lg font-bold tabular-nums text-stone-900">
              Every {advisory.recommendedIntervalDays}d
            </div>
            <div className="text-[11px] text-stone-500 capitalize">{methodOverride} system</div>
          </div>

          <div className="rounded-xl border border-stone-200 p-3.5">
            <div className="text-xs text-stone-500">3-Day Forecast Rain</div>
            <div className="mt-1 text-lg font-bold tabular-nums text-stone-900">
              {advisory.rainExpected3DaysMm} mm
            </div>
            <div className="text-[11px] text-stone-500">Open-Meteo forecast</div>
          </div>

          <div className="rounded-xl border border-stone-200 p-3.5">
            <div className="text-xs text-stone-500">ET₀ × Crop Kc</div>
            <div className="mt-1 text-lg font-bold tabular-nums text-stone-900">
              {(advisory.et0EstimateMmDay * advisory.kcFactor).toFixed(1)} mm/d
            </div>
            <div className="text-[11px] text-stone-500 tabular-nums">
              ET₀ {advisory.et0EstimateMmDay} · Kc {advisory.kcFactor}
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 p-3.5">
            <div className="text-xs text-stone-500">System Efficiency</div>
            <div className="mt-1 text-lg font-bold tabular-nums text-stone-900">
              {advisory.efficiencyPercent}%
            </div>
            <div className="text-[11px] text-stone-500">FAO-56 model factor</div>
          </div>
        </div>

        {/* Water Conservation Tips + Honest Hardware Notice */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-stone-200 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 mb-2">
              Water Conservation Practices
            </h3>
            <ul className="space-y-1.5 text-xs text-stone-700 list-disc pl-4">
              {advisory.conservationTips.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          </div>
          <div className="flex items-start gap-2.5 rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs text-stone-700">
            <Info className="h-4 w-4 text-stone-500 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-stone-900 mb-1">Advisory-Only Scheduling Notice</div>
              <p className="leading-relaxed">{advisory.hardwareNotice}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Irrigation History Logger & Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-5 rounded-2xl border border-stone-200 bg-white p-5">
          <h3 className="flex items-center gap-1.5 text-base font-bold text-stone-900 mb-3">
            <Plus className="h-4 w-4 text-emerald-700" /> Log Irrigation Event
          </h3>
          <form onSubmit={handleLogIrrigation} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Date</span>
                <input
                  type="date"
                  required
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Method</span>
                <select
                  value={logMethod}
                  onChange={(e) =>
                    setLogMethod(e.target.value as 'drip' | 'sprinkler' | 'surface' | 'manual')
                  }
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="drip">Drip</option>
                  <option value="sprinkler">Sprinkler</option>
                  <option value="surface">Surface</option>
                  <option value="manual">Manual</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Duration (min)</span>
                <input
                  type="number"
                  min="1"
                  required
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Est. Liters</span>
                <input
                  type="number"
                  min="0"
                  required
                  value={estimatedLiters}
                  onChange={(e) => setEstimatedLiters(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-stone-700">
                Measured Soil Moisture % (Optional)
              </span>
              <input
                type="number"
                min="0"
                max="100"
                value={logMoisture}
                onChange={(e) => setLogMoisture(e.target.value)}
                placeholder="Only if measured with a moisture meter"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Notes</span>
              <input
                type="text"
                value={logNotes}
                onChange={(e) => setLogNotes(e.target.value)}
                placeholder="e.g., Morning drip zone A & B"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </label>

            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Save Irrigation Record
            </button>
          </form>
        </section>

        <section className="lg:col-span-7 rounded-2xl border border-stone-200 bg-white p-5">
          <h3 className="text-base font-bold text-stone-900 mb-3">
            Irrigation History ({cropRecords.length})
          </h3>
          {cropRecords.length === 0 ? (
            <p className="text-sm text-stone-500">
              No irrigation events logged yet. Logging watering dates refines your next recommended watering window.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-stone-200 text-xs font-semibold text-stone-500">
                  <tr>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Method</th>
                    <th className="py-2 pr-3">Duration</th>
                    <th className="py-2 pr-3">Volume</th>
                    <th className="py-2 pr-3">Moisture</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {cropRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td className="py-2.5 pr-3 tabular-nums font-medium text-stone-900 whitespace-nowrap">
                        {formatDate(rec.date)}
                      </td>
                      <td className="py-2.5 pr-3 capitalize text-stone-700">{rec.method}</td>
                      <td className="py-2.5 pr-3 tabular-nums text-stone-700">{rec.durationMinutes} min</td>
                      <td className="py-2.5 pr-3 tabular-nums text-stone-700">
                        {formatNumber(rec.estimatedLiters)} L
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums text-stone-600">
                        {typeof rec.soilMoistureReading === 'number'
                          ? `${rec.soilMoistureReading}%`
                          : '—'}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(rec.id)}
                          className="rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete record"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
