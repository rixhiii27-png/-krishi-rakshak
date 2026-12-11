import React, { useState } from 'react';
import {
  Satellite,
  Calendar,
  Activity,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Volume2,
  Info,
  History,
  Droplets,
  CloudRain,
  Bell,
  FileText,
  Sliders,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Cpu,
  Layers,
  ShieldAlert,
  Compass,
  MessageSquare,
} from 'lucide-react';
import {
  SatelliteAnalysisResult,
  HistoricalAnalysisResult,
  PredictiveIntelligenceResult,
  ObservationComparison,
  SatelliteMapLayer,
} from '@/lib/satellite-client';
import type { SatelliteAlertFrequency } from '@/lib/satellite-firestore';
import { speakText } from '@/lib/voice';
import { useI18n } from '@/components/i18n-context';
import { FarmHistoryTab } from '@/components/satellite/farm-history-tab';
import { FarmMoistureTab } from '@/components/satellite/farm-moisture-tab';
import { FarmWeatherTab } from '@/components/satellite/farm-weather-tab';
import { FarmAlertsTab } from '@/components/satellite/farm-alerts-tab';
import { FarmPredictiveTab } from '@/components/satellite/farm-predictive-tab';
import { FarmSatelliteAiTab } from '@/components/satellite/farm-satellite-ai-tab';
import { FarmReportModal } from '@/components/satellite/farm-report-modal';
import { FarmDiagnosticsModal } from '@/components/satellite/farm-diagnostics-modal';

interface FarmDashboardProps {
  data: SatelliteAnalysisResult;
  historyData?: HistoricalAnalysisResult | null;
  predictiveData?: PredictiveIntelligenceResult | null;
  activeComparison?: ObservationComparison | null;
  locationLabel?: string;
  growthStage?: string;
  onRefresh?: () => void;
  selectedPeriod: number;
  onPeriodChange: (days: number) => void;
  onCompareObservations?: (obsAId: string, obsBId: string) => Promise<void>;
  isComparing?: boolean;
  onSelectMapLayer?: (layer: SatelliteMapLayer) => void;
  isMonitoringEnabled: boolean;
  onToggleMonitoring: (enabled: boolean) => void;
  alertFrequency?: SatelliteAlertFrequency;
  onAlertFrequencyChange?: (freq: SatelliteAlertFrequency) => void;
}

type DashboardTab =
  | 'health'
  | 'water'
  | 'history'
  | 'weather'
  | 'ai'
  | 'predictive'
  | 'alerts';

export const FarmDashboard: React.FC<FarmDashboardProps> = ({
  data,
  historyData,
  predictiveData,
  activeComparison,
  locationLabel,
  growthStage,
  onRefresh,
  selectedPeriod,
  onPeriodChange,
  onCompareObservations,
  isComparing = false,
  onSelectMapLayer,
  isMonitoringEnabled,
  onToggleMonitoring,
  alertFrequency = 'off',
  onAlertFrequencyChange,
}) => {
  const { t, language } = useI18n();
  const [activeTab, setActiveTab] = useState<DashboardTab>('health');
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showDiagnosticsModal, setShowDiagnosticsModal] = useState(false);

  const effectiveComparison = activeComparison ?? historyData?.comparison ?? null;
  const healthLabel = data.healthLabel || 'Insufficient satellite information';

  const getHealthBadgeStyle = (label: string) => {
    switch (label) {
      case 'Healthy-looking vegetation':
        return 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40';
      case 'Moderate vegetation variation':
        return 'bg-lime-500/20 text-lime-200 border-lime-400/40';
      case 'Areas requiring inspection':
        return 'bg-amber-500/20 text-amber-200 border-amber-400/40';
      default:
        return 'bg-slate-600/40 text-slate-200 border-slate-500/50';
    }
  };

  const getStressLevelStyle = (level: 'Low' | 'Moderate' | 'Elevated') => {
    switch (level) {
      case 'Elevated':
        return 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800';
      case 'Moderate':
        return 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800';
      default:
        return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800';
    }
  };

  const getQualityBadge = () => {
    if (data.dataQuality === 'GOOD') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{t('sat.dataQualityGood')}</span>
        </span>
      );
    }
    if (data.dataQuality === 'LIMITED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-amber-500/20 text-amber-200 border border-amber-400/40">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>{t('sat.dataQualityLimited')}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-rose-500/20 text-rose-200 border border-rose-400/40">
        <AlertTriangle className="w-3.5 h-3.5" />
        <span>{t('sat.dataQualityUnavailable')}</span>
      </span>
    );
  };

  const tabs: Array<{ id: DashboardTab; label: string; icon: React.ReactNode }> = [
    { id: 'health', label: t('sat.tabOverview'), icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'water', label: t('sat.tabMoisture'), icon: <Droplets className="w-3.5 h-3.5" /> },
    { id: 'history', label: t('sat.tabHistory'), icon: <History className="w-3.5 h-3.5" /> },
    { id: 'weather', label: t('sat.tabWeather'), icon: <CloudRain className="w-3.5 h-3.5" /> },
    { id: 'ai', label: t('sat.tabAi'), icon: <MessageSquare className="w-3.5 h-3.5" /> },
    { id: 'predictive', label: t('sat.tabPredictive'), icon: <Sparkles className="w-3.5 h-3.5" /> },
    {
      id: 'alerts',
      label: `${t('sat.tabAlerts')}${historyData?.alerts?.length ? ` (${historyData.alerts.length})` : ''}`,
      icon: <Bell className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="space-y-5">
      {/* 1. ACTIONS ROW */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="px-3.5 py-2 rounded-xl bg-[#176B4D] hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm"
            data-testid="btn-generate-farm-report"
          >
            <FileText className="w-4 h-4" />
            <span>{t('sat.downloadReport')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDiagnosticsModal(true)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center gap-1.5 border border-slate-200 dark:border-slate-700"
          >
            <Cpu className="w-3.5 h-3.5 text-[#176B4D]" />
            <span>{t('sat.diagnosticsTitle')}</span>
          </button>
        </div>

        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center gap-1.5 border border-slate-200 dark:border-slate-700"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t('common.refresh')}</span>
          </button>
        )}
      </div>

      {/* 2. REAL OBSERVATION HEADER BANNER (Never claims live feed) */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#176B4D] text-emerald-100 font-bold text-[11px] uppercase tracking-wider">
                <Satellite className="w-3.5 h-3.5" />
                <span>{data.dataSource}</span>
              </span>
              {getQualityBadge()}
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white">{data.farmName}</h2>
            <div className="text-xs text-slate-300 font-mono tabular-nums flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                <span>Observation: <strong>{data.formattedDate}</strong></span>
              </span>
              <span>Platform: <strong>{data.platform}</strong></span>
              <span>Resolution: <strong>{data.spatialResolutionMeters ?? 10}m</strong></span>
              <span>Cloud: <strong>{data.sceneCloudCover}%</strong></span>
              <span>Usable Pixels: <strong>{data.validCoveragePercent}%</strong></span>
            </div>
          </div>

          <div className="flex flex-col sm:items-end shrink-0">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
              {t('sat.tabOverview')}
            </span>
            <div
              className={`mt-1 px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-black ${getHealthBadgeStyle(
                healthLabel,
              )}`}
            >
              {healthLabel === 'Healthy-looking vegetation'
                ? t('sat.healthHealthy')
                : healthLabel === 'Moderate vegetation variation'
                ? t('sat.healthModerate')
                : healthLabel === 'Areas requiring inspection'
                ? t('sat.healthInspect')
                : t('sat.healthInsufficient')}
            </div>
          </div>
        </div>
      </div>

      {/* 3. TAB NAVIGATION */}
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors shrink-0 ${
              activeTab === tab.id
                ? 'bg-[#176B4D] text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
            data-testid={`tab-satellite-${tab.id}`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* 4. TAB CONTENTS */}
      {activeTab === 'health' && (
        <div className="space-y-5">
          {/* 4 Real Vegetation & Water Index Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {/* NDVI */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('sat.layerNdvi')}
                </span>
                {onSelectMapLayer && data.ndviOverlay && (
                  <button
                    type="button"
                    onClick={() => onSelectMapLayer('ndvi')}
                    className="text-[10px] font-bold text-[#176B4D] hover:underline flex items-center gap-0.5"
                  >
                    <Layers className="w-3 h-3" /> {t('sat.tabMap')}
                  </button>
                )}
              </div>
              <div className="text-3xl font-black font-mono tabular-nums text-[#176B4D] dark:text-emerald-400">
                {data.meanNDVI.toFixed(2)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500">
                {data.minNDVI.toFixed(2)} – {data.maxNDVI.toFixed(2)}
              </div>
            </div>

            {/* EVI */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('sat.layerEvi')}
                </span>
                {onSelectMapLayer && data.eviOverlay && (
                  <button
                    type="button"
                    onClick={() => onSelectMapLayer('evi')}
                    className="text-[10px] font-bold text-[#176B4D] hover:underline flex items-center gap-0.5"
                  >
                    <Layers className="w-3 h-3" /> {t('sat.tabMap')}
                  </button>
                )}
              </div>
              <div className="text-3xl font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                {typeof data.meanEVI === 'number' ? data.meanEVI.toFixed(2) : '—'}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500">
                {typeof data.minEVI === 'number' && typeof data.maxEVI === 'number'
                  ? `${data.minEVI.toFixed(2)} – ${data.maxEVI.toFixed(2)}`
                  : 'EVI'}
              </div>
            </div>

            {/* NDMI */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('sat.layerNdmi')}
                </span>
                {onSelectMapLayer && data.ndmiOverlay && (
                  <button
                    type="button"
                    onClick={() => onSelectMapLayer('ndmi')}
                    className="text-[10px] font-bold text-teal-700 hover:underline flex items-center gap-0.5"
                  >
                    <Layers className="w-3 h-3" /> {t('sat.tabMap')}
                  </button>
                )}
              </div>
              <div className="text-3xl font-black font-mono tabular-nums text-teal-700 dark:text-teal-400">
                {data.meanNDMI.toFixed(2)}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{data.moistureCondition}</div>
            </div>

            {/* NDWI */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('sat.layerNdwi')}
                </span>
                {onSelectMapLayer && data.ndwiOverlay && (
                  <button
                    type="button"
                    onClick={() => onSelectMapLayer('ndwi')}
                    className="text-[10px] font-bold text-sky-700 hover:underline flex items-center gap-0.5"
                  >
                    <Layers className="w-3 h-3" /> Map
                  </button>
                )}
              </div>
              <div className="text-3xl font-black font-mono tabular-nums text-sky-700 dark:text-sky-400">
                {typeof data.meanNDWI === 'number' ? data.meanNDWI.toFixed(2) : '—'}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500">
                Area: {data.farmArea.acres} ac ({data.farmArea.hectares} ha)
              </div>
            </div>
          </div>

          {/* 4-Sector Quadrant Breakdown (NW / NE / SW / SE) */}
          {data.quadrantZones && data.quadrantZones.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#176B4D]" />
                  <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                    Field Sector Uniformity Breakdown
                  </h3>
                </div>
                <span className="text-[11px] text-slate-500">
                  Helps pinpoint which corner of your field needs physical inspection first
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {data.quadrantZones.map((q) => (
                  <div
                    key={q.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {q.label}
                      </span>
                      <span className="text-[10px] font-mono font-bold text-slate-500">{q.id}</span>
                    </div>
                    <div className="text-xl font-black font-mono tabular-nums text-[#176B4D] dark:text-emerald-400">
                      {q.meanNDVI !== null ? `NDVI ${q.meanNDVI.toFixed(2)}` : 'No clear pixels'}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {q.meanEVI !== null ? `EVI ${q.meanEVI.toFixed(2)}` : 'EVI —'} ·{' '}
                      {q.meanNDMI !== null ? `NDMI ${q.meanNDMI.toFixed(2)}` : 'NDMI —'}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 pt-1 border-t border-slate-200 dark:border-slate-700">
                      {q.status}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Module 5: Crop Stress Screening Indicators */}
          {data.stressIndicators && data.stressIndicators.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Multi-Factor Satellite + Weather Screening
                  </span>
                  <h3 className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                    Crop Stress Indicators (Requires Ground Verification)
                  </h3>
                </div>
                <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2.5 py-1 rounded-lg">
                  Indicators only — not a disease diagnosis
                </span>
              </div>

              <div className="space-y-3">
                {data.stressIndicators.map((ind) => (
                  <div
                    key={ind.id}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h4 className="text-sm font-black text-slate-900 dark:text-white">
                        {ind.category}
                      </h4>
                      <span
                        className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${getStressLevelStyle(
                          ind.level,
                        )}`}
                      >
                        {ind.level} Signal
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      {ind.summary}
                    </p>

                    {ind.basis.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {ind.basis.map((b, bi) => (
                          <span
                            key={bi}
                            className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-mono tabular-nums text-slate-600 dark:text-slate-300"
                          >
                            {b}
                          </span>
                        ))}
                      </div>
                    )}

                    {ind.fieldInspectionSteps.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                        <span className="text-[11px] font-bold text-[#176B4D] dark:text-emerald-400 block mb-1">
                          Practical Field Inspection Steps:
                        </span>
                        <ul className="list-disc list-inside text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
                          {ind.fieldInspectionSteps.map((step, si) => (
                            <li key={si}>{step}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                      <span>{ind.disclaimer}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Grounded AI Summary Card */}
          {data.aiAgronomicInsight && (
            <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#176B4D] text-white flex items-center justify-center">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      Krishi Satellite AI Agronomic Summary
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Grounded in retrieved {data.dataSource} indices &amp; Open-Meteo rainfall
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => speakText(data.aiAgronomicInsight || '', language)}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-[#176B4D] dark:text-emerald-300 font-bold text-xs flex items-center gap-1.5"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Listen</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('ai')}
                    className="px-3 py-1.5 rounded-xl bg-[#176B4D] text-white font-bold text-xs"
                  >
                    Ask Follow-Up
                  </button>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                {data.aiAgronomicInsight}
              </p>

              <div className="text-[11px] text-slate-600 dark:text-slate-400 border-t border-emerald-200/70 dark:border-emerald-800/60 pt-2 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0 text-[#176B4D]" />
                <span>
                  Satellite reflectance shows vegetation density and moisture variation. Always verify crop health directly on the ground.
                </span>
              </div>
            </div>
          )}

          {/* Documented Classification Thresholds */}
          {data.healthThresholds && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Documented Field Health Classification Thresholds
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {Object.entries(data.healthThresholds).map(([label, desc]) => (
                  <div
                    key={label}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                  >
                    <strong className="text-slate-900 dark:text-white block">{label}</strong>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'water' && (
        <FarmMoistureTab
          currentNdmi={data.meanNDMI}
          minNdmi={data.minNDMI}
          maxNdmi={data.maxNDMI}
          currentNdwi={data.meanNDWI}
          minNdwi={data.minNDWI}
          maxNdwi={data.maxNDWI}
          moistureCondition={data.moistureCondition}
          moistureTrend={historyData?.moistureTrend || 'Insufficient Data'}
          observations={historyData?.observations || []}
          selectedPeriod={selectedPeriod}
          onPeriodChange={onPeriodChange}
          onSelectMapLayer={onSelectMapLayer}
        />
      )}

      {activeTab === 'history' && (
        <FarmHistoryTab
          observations={historyData?.observations || []}
          comparison={effectiveComparison}
          intervalComparisons={historyData?.intervalComparisons}
          vegetationTrend={historyData?.vegetationTrend || 'Insufficient Data'}
          selectedPeriod={selectedPeriod}
          onPeriodChange={onPeriodChange}
          onCompareObservations={onCompareObservations}
          isComparing={isComparing}
          onShowChangeMap={() => onSelectMapLayer && onSelectMapLayer('change')}
        />
      )}

      {activeTab === 'weather' && (
        <FarmWeatherTab
          correlationPoints={historyData?.weatherCorrelation || historyData?.weatherTimeline || []}
          insights={historyData?.weatherInsights || []}
        />
      )}

      {activeTab === 'ai' && (
        <FarmSatelliteAiTab
          analysis={data}
          comparison={effectiveComparison}
          locationLabel={locationLabel}
          growthStage={growthStage}
          forecast7DayRainfallMm={predictiveData?.weatherRisk?.next7DaysRainfallMm}
        />
      )}

      {activeTab === 'predictive' && (
        predictiveData ? (
          <FarmPredictiveTab predictiveData={predictiveData} onRefresh={onRefresh} />
        ) : (
          <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              7-Day Predictive Outlook Pending
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Requires at least two clear historical satellite observations plus weather forecast data to estimate a short-term vegetation trajectory.
            </p>
          </div>
        )
      )}

      {activeTab === 'alerts' && (
        <FarmAlertsTab
          alerts={historyData?.alerts || []}
          monitoringScore={historyData?.monitoringScore}
          isMonitoringEnabled={isMonitoringEnabled}
          onToggleMonitoring={onToggleMonitoring}
          alertFrequency={alertFrequency}
          onAlertFrequencyChange={onAlertFrequencyChange}
          validCoveragePercent={data.validCoveragePercent}
        />
      )}

      {/* 5. EXPANDABLE RADIOMETRIC METADATA */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <button
          type="button"
          onClick={() => setShowTechnicalDetails(!showTechnicalDetails)}
          className="w-full p-4 text-left flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50"
        >
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#176B4D]" />
            <span>Radiometric Metadata, Spectral Formulas &amp; Data Sources</span>
          </div>
          {showTechnicalDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showTechnicalDetails && (
          <div className="p-4 pt-0 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 space-y-1">
                <strong className="text-slate-900 dark:text-white block">Satellite Source &amp; Platform</strong>
                <span>{data.dataSource} ({data.platform})</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 space-y-1">
                <strong className="text-slate-900 dark:text-white block">Scene Tile ID &amp; Resolution</strong>
                <span className="font-mono text-[11px] break-all">
                  {data.tileId || 'N/A'} · {data.spatialResolutionMeters ?? 10}m
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 space-y-1">
                <strong className="text-slate-900 dark:text-white block">Processing &amp; Cloud Masking</strong>
                <span>
                  BOA Surface Reflectance · SCL / QA_PIXEL Cloud Mask ({data.cloudMaskedPercent ?? 0}% masked)
                  {data.processingDate ? ` · Processed ${data.processingDate.slice(0, 10)}` : ''}
                </span>
              </div>
              {data.indexDefinitions &&
                Object.entries(data.indexDefinitions).map(([key, def]) => (
                  <div key={key} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 space-y-1">
                    <strong className="text-slate-900 dark:text-white block">{def.name}</strong>
                    <div className="font-mono text-[11px] text-[#176B4D] dark:text-emerald-400">
                      {def.formula}
                    </div>
                    <span className="text-[11px] block">{def.bands} ({def.resolution})</span>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>

      {/* 6. MODALS */}
      <FarmReportModal
        isOpen={showReportModal}
        onClose={() => setShowReportModal(false)}
        analysis={data}
        history={historyData}
        predictiveData={predictiveData}
      />

      <FarmDiagnosticsModal
        isOpen={showDiagnosticsModal}
        onClose={() => setShowDiagnosticsModal(false)}
      />
    </div>
  );
};
