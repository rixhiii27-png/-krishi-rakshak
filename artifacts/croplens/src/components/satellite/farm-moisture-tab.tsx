import React, { useState } from 'react';
import {
  Droplets,
  TrendingUp,
  TrendingDown,
  Minus,
  Info,
  Layers,
  Waves,
} from 'lucide-react';
import { HistoricalObservation, SatelliteMapLayer } from '@/lib/satellite-client';
import { useI18n } from '@/components/i18n-context';

interface FarmMoistureTabProps {
  currentNdmi?: number;
  minNdmi?: number;
  maxNdmi?: number;
  currentNdwi?: number;
  minNdwi?: number;
  maxNdwi?: number;
  moistureCondition?: 'Lower moisture indicator' | 'Moderate moisture indicator' | 'Higher moisture indicator';
  moistureTrend?: 'Moisture Improving' | 'Moisture Stable' | 'Moisture Declining' | 'Insufficient Data';
  observations: HistoricalObservation[];
  selectedPeriod: number;
  onPeriodChange: (days: number) => void;
  onSelectMapLayer?: (layer: SatelliteMapLayer) => void;
}

export const FarmMoistureTab: React.FC<FarmMoistureTabProps> = ({
  currentNdmi = 0,
  minNdmi,
  maxNdmi,
  currentNdwi = 0,
  minNdwi,
  maxNdwi,
  moistureCondition = 'Moderate moisture indicator',
  moistureTrend = 'Moisture Stable',
  observations,
  selectedPeriod,
  onPeriodChange,
  onSelectMapLayer,
}) => {
  const { t } = useI18n();
  const [selectedObs, setSelectedObs] = useState<HistoricalObservation | null>(null);

  const usableObs = observations.filter((o) => o.dataQuality !== 'UNAVAILABLE');

  const getTrendBadge = (trend: string) => {
    switch (trend) {
      case 'Moisture Improving':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
            <span>Canopy Moisture Improving</span>
          </span>
        );
      case 'Moisture Declining':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <TrendingDown className="w-3.5 h-3.5 text-amber-600" />
            <span>Canopy Moisture Declining</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            <Minus className="w-3.5 h-3.5 text-slate-500" />
            <span>{trend}</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl bg-slate-900 text-white p-5 border border-slate-800 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
              <Droplets className="w-3.5 h-3.5" />
              <span>{t('sat.moistureHeroBadge')}</span>
            </div>
            <h3 className="text-lg sm:text-xl font-black mt-1">
              {t('sat.moistureHeroTitle')}
            </h3>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl">
              {t('sat.moistureHeroDesc')}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {onSelectMapLayer && (
              <>
                <button
                  type="button"
                  onClick={() => onSelectMapLayer('ndwi')}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{t('sat.showNdwiMap')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectMapLayer('ndmi')}
                  className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{t('sat.showNdmiMap')}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Scientific Limitation Guardrail */}
      <div className="p-4 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 flex items-start gap-3 text-xs text-sky-950 dark:text-sky-100">
        <Info className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong className="block mb-0.5">{t('sat.opticalLimitationTitle')}:</strong>
          {t('sat.opticalLimitationBody')}
        </div>
      </div>

      {/* Dual Index Side-by-Side Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* NDMI Canopy Water */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                {t('sat.canopyWaterTitle')}
              </span>
              <h4 className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                Normalized Difference Moisture Index
              </h4>
            </div>
            <Droplets className="w-5 h-5 text-teal-600 shrink-0" />
          </div>

          <div className="flex items-baseline justify-between">
            <span className="text-3xl font-black font-mono tabular-nums text-teal-700 dark:text-teal-400">
              {currentNdmi >= 0 ? `+${currentNdmi.toFixed(2)}` : currentNdmi.toFixed(2)}
            </span>
            <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 border border-teal-200 dark:border-teal-800">
              {moistureCondition}
            </span>
          </div>

          {typeof minNdmi === 'number' && typeof maxNdmi === 'number' && (
            <div className="text-xs font-mono tabular-nums text-slate-500">
              Field range: {minNdmi.toFixed(2)} to {maxNdmi.toFixed(2)}
            </div>
          )}

          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200">
            NDMI = (NIR - SWIR1) / (NIR + SWIR1) &nbsp;[B08 / B11 · 20m]
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Sensitive to water stored inside plant leaves. Values below 0.05 on a vegetated crop often indicate canopy water stress or crop maturity; values above 0.25 indicate well-hydrated canopy foliage.
          </p>
        </div>

        {/* NDWI Surface Water */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                {t('sat.surfaceWaterTitle')}
              </span>
              <h4 className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                Normalized Difference Water Index
              </h4>
            </div>
            <Waves className="w-5 h-5 text-sky-600 shrink-0" />
          </div>

          <div className="flex items-baseline justify-between">
            <span className="text-3xl font-black font-mono tabular-nums text-sky-700 dark:text-sky-400">
              {currentNdwi >= 0 ? `+${currentNdwi.toFixed(2)}` : currentNdwi.toFixed(2)}
            </span>
            <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-800">
              {currentNdwi >= 0.1
                ? 'Surface water / flooded cue'
                : currentNdwi >= -0.15
                  ? 'Moist surface / sparse canopy'
                  : 'Vegetated / dry surface'}
            </span>
          </div>

          {typeof minNdwi === 'number' && typeof maxNdwi === 'number' && (
            <div className="text-xs font-mono tabular-nums text-slate-500">
              Field range: {minNdwi.toFixed(2)} to {maxNdwi.toFixed(2)}
            </div>
          )}

          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200">
            NDWI = (Green - NIR) / (Green + NIR) &nbsp;[B03 / B08 · 10m]
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Highlights standing water, flooded paddy plots, or waterlogged depressions (positive values). Healthy terrestrial green vegetation normally reads negative (-0.20 to -0.60) because leaves strongly reflect NIR.
          </p>
        </div>
      </div>

      {/* Historical Moisture Trend Chart */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Canopy Moisture History
            </span>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              <h4 className="text-base font-black text-slate-900 dark:text-white">
                Multi-Date NDMI Trend
              </h4>
              {getTrendBadge(moistureTrend)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            {[
              { label: '30D', days: 30 },
              { label: '60D', days: 60 },
              { label: '90D', days: 90 },
              { label: '6M', days: 180 },
              { label: '1Y', days: 365 },
            ].map((p) => (
              <button
                key={p.days}
                type="button"
                onClick={() => onPeriodChange(p.days)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                  selectedPeriod === p.days
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {usableObs.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 text-xs">
            No clear satellite observations were found for moisture tracking in this window.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="h-44 sm:h-52 w-full flex items-end justify-between gap-2 border-b border-l border-slate-200 dark:border-slate-700 px-3 pb-2">
              {usableObs.map((obs, idx) => {
                const normalizedNdmi = Math.max(12, Math.min(100, Math.round(((obs.meanNDMI + 0.25) / 0.7) * 100)));
                const isSelected = selectedObs?.id === obs.id;

                return (
                  <div
                    key={obs.id || idx}
                    className="flex-1 flex flex-col items-center justify-end h-full cursor-pointer"
                    onClick={() => setSelectedObs(obs)}
                  >
                    <div
                      style={{ height: `${normalizedNdmi}%` }}
                      className={`w-full max-w-[34px] rounded-t-lg transition-all flex items-start justify-center py-1 ${
                        isSelected
                          ? 'bg-sky-700 ring-2 ring-sky-400 shadow-md'
                          : obs.meanNDMI >= 0.2
                            ? 'bg-sky-600 hover:bg-sky-500'
                            : obs.meanNDMI >= 0.05
                              ? 'bg-teal-600 hover:bg-teal-500'
                              : 'bg-amber-500 hover:bg-amber-400'
                      }`}
                    >
                      <span className="text-[9px] font-mono tabular-nums font-black text-white">
                        {obs.meanNDMI.toFixed(2)}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono tabular-nums font-bold text-slate-500 dark:text-slate-400 mt-2 truncate max-w-[56px] text-center">
                      {obs.formattedDate.split(',')[0]}
                    </span>
                  </div>
                );
              })}
            </div>

            {selectedObs && (
              <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-sky-900 dark:text-sky-300">
                    Pass Date: {selectedObs.formattedDate}
                  </span>
                  <div className="text-slate-700 dark:text-slate-300 font-mono tabular-nums mt-0.5">
                    NDMI: <strong>{selectedObs.meanNDMI.toFixed(2)}</strong>
                    {typeof selectedObs.meanNDWI === 'number'
                      ? ` · NDWI: ${selectedObs.meanNDWI.toFixed(2)}`
                      : ''}
                    {` · ${selectedObs.moistureCondition}`}
                  </div>
                </div>
                <span className="text-[11px] font-mono tabular-nums font-semibold px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  Usable Pixels: {selectedObs.validCoveragePercent}% · Cloud: {selectedObs.sceneCloudCover}%
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
