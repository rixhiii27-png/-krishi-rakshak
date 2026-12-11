import React, { useState } from 'react';
import {
  Sparkles,
  Send,
  Volume2,
  ShieldAlert,
  Loader2,
  CheckCircle2,
  MessageSquare,
} from 'lucide-react';
import {
  SatelliteAnalysisResult,
  ObservationComparison,
  askKrishiSatelliteAi,
  SatelliteAssistantResponse,
} from '@/lib/satellite-client';
import { speakText } from '@/lib/voice';
import { useI18n } from '@/components/i18n-context';

interface FarmSatelliteAiTabProps {
  analysis: SatelliteAnalysisResult;
  comparison?: ObservationComparison | null;
  locationLabel?: string;
  growthStage?: string;
  forecast7DayRainfallMm?: number;
}

interface QaMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  groundedMetricsUsed?: string[];
  disclaimer?: string;
  modelUsed?: string;
}

const DEFAULT_QUESTIONS = [
  'Why is part of my field showing lower NDVI?',
  'Do my NDMI and NDWI values suggest possible water stress?',
  'Which section of my field should I physically inspect first?',
  'How did my field change between the two satellite dates?',
  'Does recent rainfall explain my current canopy readings?',
  'What can satellite data tell me, and what must I check in person?',
];

export const FarmSatelliteAiTab: React.FC<FarmSatelliteAiTabProps> = ({
  analysis,
  comparison,
  locationLabel,
  growthStage,
  forecast7DayRainfallMm,
}) => {
  const { t, language } = useI18n();
  const [question, setQuestion] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<QaMessage[]>([]);
  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>(DEFAULT_QUESTIONS);

  const handleAsk = async (qText?: string) => {
    const trimmed = (qText ?? question).trim();
    if (!trimmed || isLoading) return;

    setError(null);
    setIsLoading(true);
    if (!qText) setQuestion('');

    const userMsg: QaMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const response: SatelliteAssistantResponse = await askKrishiSatelliteAi({
        question: trimmed,
        language,
        farmName: analysis.farmName,
        locationLabel,
        cropType: analysis.cropTypeIfKnown,
        growthStage: growthStage && growthStage !== 'Not specified' ? growthStage : analysis.growthStage,
        analysis: {
          observationDate: analysis.observationDate,
          formattedDate: analysis.formattedDate,
          dataSource: analysis.dataSource,
          platform: analysis.platform,
          spatialResolutionMeters: analysis.spatialResolutionMeters,
          sceneCloudCover: analysis.sceneCloudCover,
          validCoveragePercent: analysis.validCoveragePercent,
          dataQuality: analysis.dataQuality,
          healthLabel: analysis.healthLabel,
          meanNDVI: analysis.meanNDVI,
          minNDVI: analysis.minNDVI,
          maxNDVI: analysis.maxNDVI,
          meanEVI: analysis.meanEVI,
          meanNDWI: analysis.meanNDWI,
          meanNDMI: analysis.meanNDMI,
          moistureCondition: analysis.moistureCondition,
          stressAreaPercentage: analysis.stressAreaPercentage,
          stressIndicators: analysis.stressIndicators?.map((s) => ({
            category: s.category,
            level: s.level,
            summary: s.summary,
          })),
          quadrantZones: analysis.quadrantZones?.map((q) => ({
            label: q.label,
            meanNDVI: q.meanNDVI,
            status: q.status,
          })),
        },
        comparison: comparison
          ? {
              dateA: comparison.observationA.formattedDate,
              dateB: comparison.observationB.formattedDate,
              ndviDifference: comparison.ndviDifference,
              eviDifference: comparison.eviDifference,
              ndwiDifference: comparison.ndwiDifference,
              ndmiDifference: comparison.ndmiDifference,
              cloudCoverA: comparison.cloudCoverA ?? comparison.observationA.sceneCloudCover,
              cloudCoverB: comparison.cloudCoverB ?? comparison.observationB.sceneCloudCover,
              summary: comparison.summary,
            }
          : null,
        weatherSummary: analysis.weatherContext
          ? {
              recent14DayRainfallMm: analysis.weatherContext.recent14DayRainfallMm,
              recent7DayRainfallMm: analysis.weatherContext.recent7DayRainfallMm,
              avgMaxTempC: analysis.weatherContext.avgMaxTempC,
              forecast7DayRainfallMm,
            }
          : null,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: response.answer,
          groundedMetricsUsed: response.groundedMetricsUsed,
          disclaimer: response.disclaimer,
          modelUsed: response.modelUsed,
        },
      ]);

      if (Array.isArray(response.suggestedQuestions) && response.suggestedQuestions.length > 0) {
        setSuggestedQuestions(response.suggestedQuestions);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to get a grounded answer right now. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#176B4D] text-white p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('sat.tabAi')}</span>
            </div>
            <h3 className="text-lg sm:text-xl font-black mt-1">
              {t('sat.askSatelliteAi')}
            </h3>
            <p className="text-xs text-emerald-100 mt-1 max-w-2xl">
              {t('sat.scientificDisclaimer')}
            </p>
          </div>
        </div>

        {/* Grounded Data Strip */}
        <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap gap-2 text-[11px] font-mono tabular-nums">
          <span className="px-2.5 py-1 rounded-lg bg-white/10">
            {analysis.formattedDate}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-white/10">
            NDVI: {analysis.meanNDVI.toFixed(2)}
          </span>
          {typeof analysis.meanEVI === 'number' && (
            <span className="px-2.5 py-1 rounded-lg bg-white/10">
              EVI: {analysis.meanEVI.toFixed(2)}
            </span>
          )}
          {typeof analysis.meanNDWI === 'number' && (
            <span className="px-2.5 py-1 rounded-lg bg-white/10">
              NDWI: {analysis.meanNDWI.toFixed(2)}
            </span>
          )}
          <span className="px-2.5 py-1 rounded-lg bg-white/10">
            NDMI: {analysis.meanNDMI.toFixed(2)}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-white/10">
            {t('sat.cloudCover')}: {analysis.sceneCloudCover}%
          </span>
          {analysis.weatherContext && (
            <span className="px-2.5 py-1 rounded-lg bg-white/10">
              {t('sat.rainfall14d')}: {analysis.weatherContext.recent14DayRainfallMm} mm
            </span>
          )}
        </div>
      </div>

      {/* Scientific Honesty Guardrail */}
      <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-200">
        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <span>
          <strong>{t('sat.uncertaintyNote')}:</strong> {t('sat.scientificDisclaimer')}
        </span>
      </div>

      {/* Quick Farmer Questions */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
          Suggested Farmer Questions
        </div>
        <div className="flex flex-wrap gap-2">
          {suggestedQuestions.map((sq, idx) => (
            <button
              key={idx}
              type="button"
              disabled={isLoading}
              onClick={() => handleAsk(sq)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors text-left"
            >
              {sq}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation Thread */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-4 space-y-4 min-h-[220px] max-h-[460px] overflow-y-auto">
          {messages.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <MessageSquare className="w-7 h-7 text-emerald-600 mx-auto" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Ask anything about {analysis.farmName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Tap a suggested question above or type your own question below to get an explanation backed by your actual Sentinel-2 / Landsat measurements.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl p-3.5 text-xs sm:text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#176B4D] text-white font-semibold'
                      : 'bg-slate-50 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 space-y-2.5'
                  }`}
                >
                  <div className="whitespace-pre-line">{msg.text}</div>

                  {msg.role === 'assistant' && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
                      {msg.groundedMetricsUsed && msg.groundedMetricsUsed.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Grounded in:</span>
                          </span>
                          {msg.groundedMetricsUsed.slice(0, 6).map((m, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-mono tabular-nums text-slate-700 dark:text-slate-300"
                            >
                              {m}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          {msg.disclaimer}
                        </span>
                        <button
                          type="button"
                          onClick={() => speakText(msg.text, language)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1 shrink-0 hover:bg-emerald-100"
                        >
                          <Volume2 className="w-3 h-3" />
                          <span>{t('voice.speakResponse')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t('common.loading')}</span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="p-3 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t('sat.satelliteAiPlaceholder')}
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#176B4D]"
            data-testid="input-satellite-ai-question"
          />
          <button
            type="submit"
            disabled={isLoading || !question.trim()}
            className="px-4 py-2.5 rounded-xl bg-[#176B4D] hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5"
            data-testid="btn-ask-satellite-ai"
          >
            <Send className="w-4 h-4" />
            <span>{t('sat.sendQuestion')}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
