import {
  AlertTriangle,
  ArrowRight,
  Bell,
  RotateCcw,
  X,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import type {
  AlertPreferences,
  FarmAlertItem,
  FarmAlertType,
  SmartFarmTab,
} from '@/lib/smart-farm-types';

interface AlertsModuleProps {
  alerts: FarmAlertItem[];
  dismissedIds: string[];
  prefs: AlertPreferences;
  onTogglePref: (key: FarmAlertType) => void;
  onDismissAlert: (id: string) => void;
  onRestoreDismissed: () => void;
  onNavigateTab: (tab: SmartFarmTab) => void;
}

const PREF_LABELS: Array<{ key: FarmAlertType; label: string; desc: string }> = [
  { key: 'irrigation', label: 'Irrigation Reminders', desc: 'Alert when watering interval is due or moisture is low' },
  { key: 'activity', label: 'Crop Calendar Activities', desc: 'Notify 5 days ahead of scheduled stage operations' },
  { key: 'harvest', label: 'Harvest Window', desc: 'Alert within 14 days of expected crop maturity' },
  { key: 'weather', label: 'Weather Risk Advisories', desc: 'Heavy rainfall (>15mm) or extreme heat (>40°C) forecast' },
  { key: 'satellite', label: 'Satellite Pass Updates', desc: 'New Sentinel-2 NDVI/stress availability from saved fields' },
  { key: 'soil_test', label: 'Soil Health Card Reminders', desc: 'Prompt if no soil test or report is over 1 year old' },
  { key: 'inspection', label: 'Crop Health Follow-Up', desc: 'Remind about unresolved pest or symptom logs' },
  { key: 'low_stock', label: 'Low Resource Stock', desc: 'Notify when seeds, manure, or inputs cross your threshold' },
];

export function AlertsModule({
  alerts,
  dismissedIds,
  prefs,
  onTogglePref,
  onDismissAlert,
  onRestoreDismissed,
  onNavigateTab,
}: AlertsModuleProps) {
  const { t } = useI18n();

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Active Data-Driven Alerts Feed */}
      <section className="lg:col-span-7 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {t('sf.alerts.eyebrow' as never) || 'Module 13 · Smart Farm Alert System'}
            </div>
            <h2 className="mt-0.5 text-xl font-bold text-stone-900">
              Active Farm Advisories ({alerts.length})
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Generated strictly from your live Open-Meteo weather forecast, saved crop calendar, soil tests, inventory thresholds, and satellite records — zero fake alarms.
            </p>
          </div>
          {dismissedIds.length > 0 && (
            <button
              type="button"
              onClick={onRestoreDismissed}
              className="inline-flex items-center gap-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Restore Dismissed ({dismissedIds.length})
            </button>
          )}
        </div>

        {alerts.length === 0 ? (
          <div className="rounded-xl border border-stone-100 bg-stone-50 p-5 text-sm text-stone-600">
            All clear. No active alerts triggered under your current preferences.
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {alerts.map((al) => (
              <div key={al.id} className="flex items-start justify-between gap-3 py-3.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <AlertTriangle
                      className={`h-4 w-4 shrink-0 ${
                        al.severity === 'attention'
                          ? 'text-amber-600'
                          : al.severity === 'advisory'
                            ? 'text-emerald-700'
                            : 'text-stone-400'
                      }`}
                    />
                    <span className="text-sm font-bold text-stone-900">{al.title}</span>
                    <span className="text-[11px] text-stone-400">· {al.sourceLabel}</span>
                  </div>
                  <p className="mt-1 pl-6 text-xs text-stone-600 leading-relaxed">{al.message}</p>
                  {al.actionTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab(al.actionTab!)}
                      className="mt-2 ml-6 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      Open Related Module <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDismissAlert(al.id)}
                  className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                  title="Dismiss alert"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Configurable Alert Categories */}
      <section className="lg:col-span-5 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <h3 className="flex items-center gap-2 text-base font-bold text-stone-900 mb-3">
          <Bell className="h-4 w-4 text-emerald-700" />
          Alert Preferences
        </h3>
        <div className="divide-y divide-stone-100">
          {PREF_LABELS.map((item) => {
            const enabled = prefs[item.key];
            return (
              <div key={item.key} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-stone-900">{item.label}</div>
                  <div className="text-xs text-stone-500">{item.desc}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => onTogglePref(item.key)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    enabled ? 'bg-emerald-600' : 'bg-stone-200'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
