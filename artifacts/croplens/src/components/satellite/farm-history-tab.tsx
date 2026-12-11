import React, { useEffect, useState } from 'react';
import {
  History,
  TrendingUp,
  TrendingDown,
  Minus,
  Info,
  AlertTriangle,
  Layers,
  Loader2,
  ArrowLeftRight,
} from 'lucide-react';
import {
  HistoricalObservation,
  ObservationComparison,
  IntervalComparisonSummary,
  SpatialChangeZone,
} from '@/lib/satellite-client';

interface FarmHistoryTabProps {
  observations: HistoricalObservation[];
  comparison: ObservationComparison | null;
  intervalComparisons?: {
    sevenDay: IntervalComparisonSummary;
    fifteenDay: IntervalComparisonSummary;
    thirtyDay: IntervalComparisonSummary;
    seasonal: IntervalComparisonSummary;
  };
  vegetationTrend: 'Improving' | 'Stable' | 'Declining' | 'Insufficient Data';
  selectedPeriod: number;
  onPeriodChange: (days: number) => void;
  onCompareObservations?: (obsAId: string, obsBId: string) => Promise<void>;
  onShowChangeMap?: () => void;
  onSelectObservation?: (obs: HistoricalObservation) => void;
  onSelectChangeZone?: (zone: SpatialChangeZone) => void;
  isComparing?: boolean;
}

export const FarmHistoryTab: React.FC<FarmHistoryTabProps> = ({
  observations,
  comparison,
  intervalComparisons,
  vegetationTrend,
  selectedPeriod,
  onPeriodChange,
  onCompareObservations,
  onShowChangeMap,
  onSelectObservation,
  onSelectChangeZone,
  isComparing = false,
}) => {
  const usableObs = observations.filter((o) => o.dataQuality !== 'UNAVAILABLE');
  const [selectedObsAId, setSelectedObsAId] = useState<string>(
    comparison?.observationA.id || usableObs[0]?.id || '',
  );
  const [selectedObsBId, setSelectedObsBId] = useState<string>(
    comparison?.observationB.id || usableObs[usableObs.length - 1]?.id || '',
  );
  const [activePoint, setActivePoint] = useState<HistoricalObservation | null>(null);

  useEffect(() => {
    if (comparison?.observationA.id) setSelectedObsAId(comparison.observationA.id);
    else if (usableObs.length >= 2) setSelectedObsAId(usableObs[0].id);

    if (comparison?.observationB.id) setSelectedObsBId(comparison.observationB.id);
    else if (usableObs.length >= 2) setSelectedObsBId(usableObs[usableObs.length - 1].id);
  }, [comparison?.observationA.id, comparison?.observationB.id, observations.length]);

  const handleRunCompare = async () => {
    if (!onCompareObservations || !selectedObsAId || !selectedObsBId || selectedObsAId === selectedObsBId) {
      return;
    }
    await onCompareObservations(selectedObsAId, selectedObsBId);
  };

  const getTrendBadge = (trend: string) => {
    switch (trend) {
      case 'Improving':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
            <span>Canopy Vigor Improving</span>
          </span>
        );
      case 'Declining':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <TrendingDown className="w-3.5 h-3.5 text-amber-600" />
            <span>Canopy Vigor Declining</span>
          </span>
        );
      case 'Insufficient Data':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            <AlertTriangle className="w-3.5 h-3.5 text-slate-500" />
            <span>Insufficient Clear Passes</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
            <Minus className="w-3.5 h-3.5 text-slate-500" />
            <span>Canopy Vigor Stable</span>
          </span>
        );
    }
  };

  const intervals: IntervalComparisonSummary[] = intervalComparisons
    ? [
        intervalComparisons.sevenDay,
        intervalComparisons.fifteenDay,
        intervalComparisons.thirtyDay,
        intervalComparisons.seasonal,
      ]
    : [];

  return (
    <div className="space-y-5">
      {/* 1. PERIOD SELECTOR */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#176B4D] dark:text-emerald-400">
            <History className="w-5 h-5" />
          </span>
          <div>
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
              Historical Satellite Comparison
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Real multi-date BOA reflectance measurements. Missing or cloudy passes are never simulated.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          {[
            { label: '30 Days', days: 30 },
            { label: '60 Days', days: 60 },
            { label: '90 Days', days: 90 },
            { label: '6 Months', days: 180 },
            { label: '1 Year', days: 365 },
          ].map((p) => (
            <button
              key={p.days}
              type="button"
              onClick={() => onPeriodChange(p.days)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                selectedPeriod === p.days
                  ? 'bg-[#176B4D] text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2. REAL INTERVAL COMPARISONS (7-Day / 15-Day / 30-Day / Seasonal) */}
      {intervals.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {intervals.map((item) => (
            <div
              key={item.windowLabel}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  {item.windowLabel} Change
                </span>
                {item.available && item.daysApart !== undefined && (
                  <span className="text-[10px] font-mono tabular-nums text-slate-500">
                    {item.daysApart}d span
                  </span>
                )}
              </div>

              {item.available && item.observationA && item.observationB ? (
                <>
                  <div className="flex items-baseline justify-between">
                    <span
                      className={`text-2xl font-black font-mono tabular-nums ${
                        (item.ndviDifference ?? 0) >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {(item.ndviDifference ?? 0) >= 0 ? '+' : ''}
                      {(item.ndviDifference ?? 0).toFixed(2)}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">NDVI delta</span>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 space-y-0.5 border-t border-slate-100 dark:border-slate-800 pt-2">
                    <div>
                      {item.observationA.formattedDate} ({item.observationA.meanNDVI.toFixed(2)}) &rarr;{' '}
                      {item.observationB.formattedDate} ({item.observationB.meanNDVI.toFixed(2)})
                    </div>
                    <div className="text-[10px] text-slate-500">
                      NDMI delta: {(item.ndmiDifference ?? 0) >= 0 ? '+' : ''}
                      {(item.ndmiDifference ?? 0).toFixed(2)}
                      {typeof item.eviDifference === 'number'
                        ? ` · EVI: ${item.eviDifference >= 0 ? '+' : ''}${item.eviDifference.toFixed(2)}`
                        : ''}
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  <div className="font-bold text-slate-700 dark:text-slate-300 mb-0.5">Not Available</div>
                  <div className="text-[11px] leading-snug">
                    {item.reason || 'No two clear satellite passes fell within this interval.'}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 3. REAL TIME-SERIES CHART */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Verified Satellite Passes ({usableObs.length} clear of {observations.length} checked)
            </span>
            <h4 className="text-base font-black text-slate-900 dark:text-white mt-0.5">
              Multi-Date Mean NDVI Timeline
            </h4>
          </div>
          <div>{getTrendBadge(vegetationTrend)}</div>
        </div>

        {usableObs.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 text-xs">
            No clear satellite observations were found in this period due to cloud cover. Select a longer time window (90 Days or 6 Months).
          </div>
        ) : (
          <div className="space-y-4">
            <div className="h-48 sm:h-56 w-full flex items-end justify-between gap-2 border-b border-l border-slate-200 dark:border-slate-700 px-3 pb-2 relative">
              <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-25">
                <div className="border-b border-slate-400 text-[10px] font-mono pl-1">0.80</div>
                <div className="border-b border-slate-400 text-[10px] font-mono pl-1">0.50</div>
                <div className="border-b border-slate-400 text-[10px] font-mono pl-1">0.20</div>
                <div className="border-b border-slate-400 text-[10px] font-mono pl-1">0.00</div>
              </div>

              {usableObs.map((obs, idx) => {
                const ndviHeight = Math.max(12, Math.min(100, Math.round((Math.max(0, obs.meanNDVI) / 0.9) * 100)));
                const isSelected = activePoint?.id === obs.id;

                return (
                  <div
                    key={obs.id || idx}
                    className="flex-1 flex flex-col items-center justify-end h-full cursor-pointer"
                    onClick={() => {
                      setActivePoint(obs);
                      if (onSelectObservation) onSelectObservation(obs);
                    }}
                  >
                    <div
                      style={{ height: `${ndviHeight}%` }}
                      className={`w-full max-w-[34px] rounded-t-lg transition-all flex flex-col items-center py-1 ${
                        isSelected
                          ? 'bg-[#176B4D] ring-2 ring-emerald-400 shadow-md'
                          : obs.meanNDVI >= 0.5
                            ? 'bg-emerald-600 hover:bg-emerald-500'
                            : obs.meanNDVI >= 0.32
                              ? 'bg-lime-600 hover:bg-lime-500'
                              : 'bg-amber-500 hover:bg-amber-400'
                      }`}
                    >
                      <span className="text-[10px] font-mono tabular-nums font-black text-white">
                        {obs.meanNDVI.toFixed(2)}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono tabular-nums font-bold text-slate-600 dark:text-slate-400 mt-2 truncate max-w-[60px] text-center">
                      {obs.formattedDate.split(',')[0]}
                    </span>
                  </div>
                );
              })}
            </div>

            {activePoint && (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="font-bold text-[#176B4D] dark:text-emerald-300">
                    Pass Date: {activePoint.formattedDate} ({activePoint.platform})
                  </div>
                  <div className="font-mono tabular-nums font-black text-slate-900 dark:text-white">
                    NDVI {activePoint.meanNDVI.toFixed(2)}
                    {typeof activePoint.meanEVI === 'number' ? ` · EVI ${activePoint.meanEVI.toFixed(2)}` : ''}
                    {typeof activePoint.meanNDWI === 'number' ? ` · NDWI ${activePoint.meanNDWI.toFixed(2)}` : ''}
                    {` · NDMI ${activePoint.meanNDMI.toFixed(2)}`}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                    Cloud: {activePoint.sceneCloudCover}% · Usable Pixels: {activePoint.validCoveragePercent}% · Quality: {activePoint.dataQuality}
                  </div>
                </div>
                <span className="text-xs font-bold px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 self-start sm:self-center">
                  {activePoint.healthLabel || activePoint.moistureCondition}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. TWO-DATE SELECTOR & REAL PIXEL COMPARISON */}
      {usableObs.length >= 2 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Two-Date Change Detection
              </span>
              <h4 className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                Compare Any Two Real Satellite Observations
              </h4>
            </div>

            {comparison?.changeOverlay?.dataUrl && onShowChangeMap && (
              <button
                type="button"
                onClick={onShowChangeMap}
                className="px-3.5 py-2 rounded-xl bg-[#176B4D] hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto"
                data-testid="btn-show-change-map"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>View Change Map on Map</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3 p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 items-end">
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Earlier Observation (A)
              </label>
              <select
                value={selectedObsAId}
                onChange={(e) => setSelectedObsAId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              >
                {usableObs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.formattedDate} · NDVI {o.meanNDVI.toFixed(2)} · Cloud {o.sceneCloudCover}%
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Later Observation (B)
              </label>
              <select
                value={selectedObsBId}
                onChange={(e) => setSelectedObsBId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              >
                {usableObs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.formattedDate} · NDVI {o.meanNDVI.toFixed(2)} · Cloud {o.sceneCloudCover}%
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={isComparing || !selectedObsAId || !selectedObsBId || selectedObsAId === selectedObsBId}
              onClick={handleRunCompare}
              className="px-4 py-2 rounded-xl bg-[#176B4D] hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              data-testid="btn-compare-two-dates"
            >
              {isComparing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowLeftRight className="w-3.5 h-3.5" />}
              <span>Compare Dates</span>
            </button>
          </div>

          {comparison && (
            <div className="space-y-3">
              {/* Cloud cover caveat */}
              {comparison.cloudCaveat && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{comparison.cloudCaveat}</span>
                </div>
              )}

              {/* Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] font-bold text-slate-500 block">NDVI Difference</span>
                  <div
                    className={`text-xl font-black font-mono tabular-nums mt-1 ${
                      comparison.ndviDifference >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'
                    }`}
                  >
                    {comparison.ndviDifference >= 0 ? '+' : ''}
                    {comparison.ndviDifference.toFixed(2)}
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-slate-500">
                    ({comparison.percentageChange >= 0 ? '+' : ''}
                    {comparison.percentageChange}%)
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] font-bold text-slate-500 block">EVI Difference</span>
                  <div
                    className={`text-xl font-black font-mono tabular-nums mt-1 ${
                      (comparison.eviDifference ?? 0) >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'
                    }`}
                  >
                    {typeof comparison.eviDifference === 'number'
                      ? `${comparison.eviDifference >= 0 ? '+' : ''}${comparison.eviDifference.toFixed(2)}`
                      : '—'}
                  </div>
                  <span className="text-[10px] text-slate-500">Canopy vigor</span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] font-bold text-slate-500 block">NDMI Difference</span>
                  <div
                    className={`text-xl font-black font-mono tabular-nums mt-1 ${
                      comparison.ndmiDifference >= 0 ? 'text-blue-700 dark:text-blue-400' : 'text-amber-600'
                    }`}
                  >
                    {comparison.ndmiDifference >= 0 ? '+' : ''}
                    {comparison.ndmiDifference.toFixed(2)}
                  </div>
                  <span className="text-[10px] text-slate-500">Canopy moisture</span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] font-bold text-slate-500 block">Pixel Shift Breakdown</span>
                  <div className="text-xs font-mono tabular-nums font-bold text-slate-800 dark:text-slate-100 mt-1 space-y-0.5">
                    <div className="text-emerald-700 dark:text-emerald-400">
                      Improved: {comparison.improvedPercent ?? 0}%
                    </div>
                    <div className="text-rose-600 dark:text-rose-400">
                      Declined: {comparison.declinedPercent ?? 0}%
                    </div>
                  </div>
                </div>
              </div>

              {/* Summary */}
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-2 text-xs text-slate-800 dark:text-slate-200">
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-[#176B4D] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong>Comparison Summary:</strong> {comparison.summary}
                  </p>
                </div>
                {comparison.possibleCauses.length > 0 && (
                  <ul className="list-disc list-inside text-[11px] text-slate-600 dark:text-slate-300 pl-6 space-y-0.5">
                    {comparison.possibleCauses.map((cause, cidx) => (
                      <li key={cidx}>{cause}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. QUADRANT CHANGE ZONES */}
      {comparison?.changeZones && comparison.changeZones.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
          <h4 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
            Field Sector Shifts ({comparison.observationA.formattedDate} &rarr; {comparison.observationB.formattedDate})
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {comparison.changeZones.map((zone) => (
              <div
                key={zone.id}
                onClick={() => onSelectChangeZone && onSelectChangeZone(zone)}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 cursor-pointer transition-colors space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{zone.approxLocation}</span>
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">{zone.category}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Date A</span>
                    <strong>{zone.previousNdvi.toFixed(2)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Date B</span>
                    <strong>{zone.currentNdvi.toFixed(2)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Delta</span>
                    <strong className={zone.ndviDifference >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                      {zone.ndviDifference >= 0 ? '+' : ''}
                      {zone.ndviDifference.toFixed(2)}
                    </strong>
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">{zone.statusNote}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
