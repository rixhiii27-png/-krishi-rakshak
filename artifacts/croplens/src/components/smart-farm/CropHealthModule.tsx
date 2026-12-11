import { useState, type ChangeEvent } from 'react';
import { Link } from 'wouter';
import {
  Camera,
  CheckCircle2,
  CloudSun,
  Image as ImageIcon,
  Plus,
  Satellite,
  ShieldAlert,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import type { CropObservation, FarmCrop } from '@/lib/smart-farm-types';
import { computeCropProgress } from '@/lib/smart-farm-agronomy';
import type { WeatherForecast } from '@/lib/weather-service';
import type { SavedSatelliteObservation } from '@/lib/satellite-firestore';

interface CropHealthModuleProps {
  activeCrop: FarmCrop | null;
  observations: CropObservation[];
  weather: WeatherForecast | null;
  latestSatellite: SavedSatelliteObservation | null;
  onAddObservation: (input: Omit<CropObservation, 'id' | 'userId' | 'createdAt'>) => Promise<void>;
  onUpdateObservationStatus: (
    obs: CropObservation,
    status: CropObservation['status'],
  ) => Promise<void>;
  onDeleteObservation: (id: string) => Promise<void>;
}

export function CropHealthModule({
  activeCrop,
  observations,
  weather,
  latestSatellite,
  onAddObservation,
  onUpdateObservationStatus,
  onDeleteObservation,
}: CropHealthModuleProps) {
  const { t, formatDate } = useI18n();
  const progress = activeCrop ? computeCropProgress(activeCrop) : null;

  const [symptoms, setSymptoms] = useState('');
  const [affectedArea, setAffectedArea] = useState('Border rows (~5% of plot)');
  const [severity, setSeverity] = useState<'low' | 'moderate' | 'high'>('moderate');
  const [photoPreview, setPhotoPreview] = useState<string>('');

  const cropObs = observations.filter((o) => !activeCrop || o.farmCropId === activeCrop.id);

  const handlePhotoSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symptoms.trim()) return;
    await onAddObservation({
      farmCropId: activeCrop?.id || 'crop_primary',
      date: new Date().toISOString().split('T')[0],
      cropName: activeCrop?.cropName || 'Farm Crop',
      growthStage: progress?.stageLabel || 'Active Growth',
      symptoms: symptoms.trim(),
      affectedArea: affectedArea.trim() || 'Unspecified section',
      severity,
      status: 'possible_symptom',
      photoDataUrl: photoPreview || undefined,
    });
    setSymptoms('');
    setPhotoPreview('');
  };

  return (
    <div className="space-y-6">
      {/* Header + Cross-Module Integration with CropLens & Ask an Expert */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {t('sf.health.eyebrow' as never) || 'Module 7 · Crop Health & Pest Monitoring'}
            </div>
            <h2 className="mt-0.5 text-xl font-bold text-stone-900">
              {t('sf.health.title' as never) || 'Field Symptom Log, Photo Capture & Expert Escalation'}
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Track field observations over time alongside local humidity and satellite canopy stress. Use CropLens Vision for AI leaf analysis or consult a KVK agronomist before chemical spraying.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/scan"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Camera className="h-3.5 w-3.5" /> Open CropLens Scan
            </Link>
            <Link
              href="/expert"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
            >
              <UserCheck className="h-3.5 w-3.5" /> Ask an Expert
            </Link>
          </div>
        </div>

        {/* Environmental Risk Context Strip */}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-stone-100 pt-3 text-xs text-stone-600">
          <span className="inline-flex items-center gap-1.5">
            <CloudSun className="h-3.5 w-3.5 text-emerald-700" />
            {weather
              ? `Live Weather: ${Math.round(weather.current.temperature)}°C · Humidity ${Math.round(weather.current.humidity)}%${
                  weather.current.humidity >= 80 ? ' (Fungal vigilance advised)' : ''
                }`
              : 'Live weather unavailable — set farm location'}
          </span>
          <span>·</span>
          <span className="inline-flex items-center gap-1.5">
            <Satellite className="h-3.5 w-3.5 text-emerald-700" />
            {latestSatellite
              ? `Latest Satellite NDVI: ${latestSatellite.meanNDVI.toFixed(2)} (${latestSatellite.healthLabel} on ${latestSatellite.observationDate})`
              : 'No satellite pass recorded yet'}
          </span>
        </div>
      </section>

      {/* Safety Guardrail */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <p className="leading-relaxed">
          <strong>Diagnostic &amp; Pesticide Safety Policy:</strong> Logged entries are recorded strictly as <em>Possible Field Symptoms</em>, never as a confirmed laboratory diagnosis. Krishi Rakshak does not auto-prescribe hazardous chemical pesticides — always confirm identification via CropLens or your local KVK / agricultural officer and follow label safety intervals.
        </p>
      </div>

      {/* Symptom Logger Form + History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-5 rounded-2xl border border-stone-200 bg-white p-5">
          <h3 className="flex items-center gap-1.5 text-base font-bold text-stone-900 mb-3">
            <Plus className="h-4 w-4 text-emerald-700" /> Log Field Observation
          </h3>
          <form onSubmit={handleSubmit} className="space-y-3">
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Observed Symptoms *</span>
              <textarea
                rows={3}
                required
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                placeholder="Describe leaf spots, curling, yellowing, stem holes, wilting, or visible insects..."
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Affected Area</span>
                <input
                  type="text"
                  value={affectedArea}
                  onChange={(e) => setAffectedArea(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Visual Severity</span>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as 'low' | 'moderate' | 'high')}
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="low">Low (Isolated plants)</option>
                  <option value="moderate">Moderate (Patchy spread)</option>
                  <option value="high">High (Rapid spread)</option>
                </select>
              </label>
            </div>

            <div>
              <span className="block text-xs font-semibold text-stone-700 mb-1">
                Field Photo (Optional local reference)
              </span>
              <div className="flex items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50">
                  <ImageIcon className="h-3.5 w-3.5" /> Attach Photo
                  <input type="file" accept="image/*" onChange={handlePhotoSelect} className="hidden" />
                </label>
                {photoPreview && (
                  <img
                    src={photoPreview}
                    alt="Symptom preview"
                    className="h-12 w-12 rounded-lg border border-stone-200 object-cover"
                  />
                )}
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Record Field Symptom
            </button>
          </form>
        </section>

        <section className="lg:col-span-7 rounded-2xl border border-stone-200 bg-white p-5">
          <h3 className="text-base font-bold text-stone-900 mb-3">
            Recorded Health Observations ({cropObs.length})
          </h3>
          {cropObs.length === 0 ? (
            <div className="rounded-xl border border-stone-100 bg-stone-50 p-5 text-sm text-stone-600">
              No crop health issues logged for {activeCrop?.cropName || 'this farm'}. Regular weekly scouting helps catch pest or nutrient problems early.
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {cropObs.map((obs) => (
                <div key={obs.id} className="py-3.5 first:pt-0 last:pb-0 flex gap-3">
                  {obs.photoDataUrl && (
                    <img
                      src={obs.photoDataUrl}
                      alt={obs.cropName}
                      className="h-16 w-16 rounded-xl border border-stone-200 object-cover shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs">
                        <span className="font-bold text-stone-900">{obs.cropName}</span>
                        <span className="text-stone-400">·</span>
                        <span className="tabular-nums text-stone-500">{formatDate(obs.date)}</span>
                        <span className="text-stone-400">·</span>
                        <span
                          className={`font-semibold uppercase ${
                            obs.severity === 'high'
                              ? 'text-red-700'
                              : obs.severity === 'moderate'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {obs.severity}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <select
                          value={obs.status}
                          onChange={(e) =>
                            onUpdateObservationStatus(
                              obs,
                              e.target.value as CropObservation['status'],
                            )
                          }
                          className="rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] font-semibold text-stone-700"
                        >
                          <option value="possible_symptom">Possible Symptom (Unconfirmed)</option>
                          <option value="monitoring">Monitoring</option>
                          <option value="escalated_expert">Escalated to Expert</option>
                          <option value="resolved">Resolved</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => onDeleteObservation(obs.id)}
                          className="rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete observation"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-1 text-sm text-stone-800">{obs.symptoms}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
                      <span>Stage: {obs.growthStage}</span>
                      <span>·</span>
                      <span>Affected: {obs.affectedArea}</span>
                      {obs.status === 'resolved' && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 className="h-3 w-3" /> Resolved
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
