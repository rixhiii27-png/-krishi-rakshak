import React from 'react';
import {
  Bell,
  AlertTriangle,
  CheckCircle2,
  Droplets,
  TrendingDown,
  Activity,
  Radio,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { FarmAlert, MonitoringScore } from '@/lib/satellite-client';
import type { SatelliteAlertFrequency } from '@/lib/satellite-firestore';
import { useI18n } from '@/components/i18n-context';

interface FarmAlertsTabProps {
  alerts: FarmAlert[];
  monitoringScore?: MonitoringScore;
  isMonitoringEnabled: boolean;
  onToggleMonitoring: (enabled: boolean) => void;
  alertFrequency?: SatelliteAlertFrequency;
  onAlertFrequencyChange?: (freq: SatelliteAlertFrequency) => void;
  validCoveragePercent?: number;
  onSelectAlert?: (alert: FarmAlert) => void;
}

export const FarmAlertsTab: React.FC<FarmAlertsTabProps> = ({
  alerts,
  monitoringScore,
  isMonitoringEnabled,
  onToggleMonitoring,
  alertFrequency = 'off',
  onAlertFrequencyChange,
  validCoveragePercent = 100,
  onSelectAlert,
}) => {
  const { t } = useI18n();
  const getAlertIcon = (type: string) => {
    switch (type) {
      case 'VEGETATION STRESS':
        return <TrendingDown className="w-5 h-5 text-rose-600" />;
      case 'MOISTURE CHANGE':
        return <Droplets className="w-5 h-5 text-sky-600" />;
      case 'RAPID CHANGE':
        return <Activity className="w-5 h-5 text-amber-600" />;
      case 'DATA QUALITY WARNING':
      default:
        return <AlertTriangle className="w-5 h-5 text-slate-500" />;
    }
  };

  const getConfidenceBadge = (conf: 'Low' | 'Medium' | 'High') => {
    switch (conf) {
      case 'High':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            High Confidence
          </span>
        );
      case 'Medium':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            Medium Confidence
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            Low Confidence
          </span>
        );
    }
  };

  const handleFrequencyPick = (freq: SatelliteAlertFrequency) => {
    if (onAlertFrequencyChange) {
      onAlertFrequencyChange(freq);
    }
    onToggleMonitoring(freq !== 'off');
  };

  return (
    <div className="space-y-5">
      {/* 1. USER-CONTROLLED ALERT FREQUENCY */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5" />
              <span>{t('sat.alertsHeroBadge')}</span>
            </div>
            <h3 className="text-lg sm:text-xl font-black text-white">
              {t('sat.alertsHeroTitle')}
            </h3>
            <p className="text-xs text-slate-300 max-w-xl">
              {t('sat.alertsHeroDesc')}
            </p>
          </div>

          {/* Frequency Selector */}
          <div className="bg-slate-800/90 p-3 rounded-xl border border-slate-700 space-y-2 shrink-0">
            <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
              {t('sat.alertFrequency')}
            </div>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'off', label: t('sat.freqOff') },
                  { id: 'immediate', label: t('sat.freqImmediate') },
                  { id: 'weekly', label: t('sat.freqWeekly') },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleFrequencyPick(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    alertFrequency === opt.id
                      ? 'bg-[#176B4D] text-white'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-700 border border-slate-700'
                  }`}
                  data-testid={`alert-freq-${opt.id}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="text-[10px] text-slate-400">
              {alertFrequency === 'off'
                ? 'Alerts paused — you can still scan on demand anytime.'
                : alertFrequency === 'immediate'
                  ? 'Alerts checked on each clear observation (usable pixels >= 30%).'
                  : 'Summary digest grouped weekly to avoid notification fatigue.'}
            </div>
          </div>
        </div>

        {/* Cloud / Quality Suppression Indicator */}
        {validCoveragePercent < 30 && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/30 text-xs text-amber-200 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <span>
              <strong>Quality Gate Active:</strong> The latest pass has only {validCoveragePercent}% usable cloud-free pixels. Automated stress alerts are suppressed until a clearer satellite pass arrives so you do not receive false alarms.
            </span>
          </div>
        )}
      </div>

      {/* 2. COMPOSITE MONITORING SCORE */}
      {monitoringScore && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                {t('sat.compositeIndicator')}
              </span>
              <h4 className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                {t('sat.monitoringScoreTitle')}
              </h4>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-2xl font-black font-mono tabular-nums text-[#176B4D] dark:text-emerald-400">
                {monitoringScore.score}/100
              </span>
              <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                {monitoringScore.rating}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
              <span className="text-[10px] font-sans text-slate-500 uppercase block font-bold">Vegetation Vigor</span>
              <strong className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block">
                {monitoringScore.breakdown.vegetationVigor}/30
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
              <span className="text-[10px] font-sans text-slate-500 uppercase block font-bold">Moisture Signal</span>
              <strong className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block">
                {monitoringScore.breakdown.moistureRetention}/30
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
              <span className="text-[10px] font-sans text-slate-500 uppercase block font-bold">Spatial Stability</span>
              <strong className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block">
                {monitoringScore.breakdown.spatialStability}/25
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
              <span className="text-[10px] font-sans text-slate-500 uppercase block font-bold">Weather Context</span>
              <strong className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block">
                {monitoringScore.breakdown.weatherResilience}/15
              </strong>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-[11px] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 flex items-start gap-2">
            <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <span>{monitoringScore.disclaimer}</span>
          </div>
        </div>
      )}

      {/* 3. ALERTS LIST */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Quality-Gated Screening Notices
            </span>
            <h4 className="text-base font-black text-slate-900 dark:text-white mt-0.5 flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#176B4D]" />
              <span>Satellite Field Alerts ({alerts.length})</span>
            </h4>
          </div>
        </div>

        {alerts.length === 0 ? (
          <div className="p-8 text-center bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200 text-xs flex flex-col items-center gap-1.5">
            <CheckCircle2 className="w-6 h-6 text-[#176B4D]" />
            <span className="font-bold">No alert thresholds crossed on recent clear passes.</span>
            <span className="text-[11px] text-slate-600 dark:text-slate-400">
              {isMonitoringEnabled
                ? 'Active monitoring will notify you when a new clear satellite observation shows meaningful change.'
                : 'Enable alert frequency above to track future clear passes automatically.'}
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                onClick={() => onSelectAlert && onSelectAlert(alert)}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 hover:border-emerald-500/50 transition-colors cursor-pointer space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0">
                      {getAlertIcon(alert.type)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                          {alert.type}
                        </span>
                        {getConfidenceBadge(alert.confidence)}
                      </div>
                      <h5 className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
                        {alert.title}
                      </h5>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-500 shrink-0">
                    {alert.formattedDate}
                  </span>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {alert.message}
                </p>

                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs text-slate-800 dark:text-slate-200">
                  <strong>Recommended Field Check:</strong> {alert.recommendedInspection}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
