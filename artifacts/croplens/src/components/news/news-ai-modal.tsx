import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AppLanguage } from '@/lib/i18n';
import { useI18n } from '@/components/i18n-context';
import {
  explainArticleWithKrishiAi,
  formatExactDateTime,
  type NewsAiExplanation,
  type NewsArticle,
} from '@/lib/news-client';
import { speakText, stopSpeaking } from '@/lib/voice';

interface NewsAiModalProps {
  article: NewsArticle | null;
  language: AppLanguage;
  onClose: () => void;
}

export function NewsAiModal({ article, language, onClose }: NewsAiModalProps) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<NewsAiExplanation | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const runExplanation = async (targetArticle: NewsArticle) => {
    setLoading(true);
    setError(null);
    setExplanation(null);
    stopSpeaking();
    setSpeaking(false);

    try {
      const result = await explainArticleWithKrishiAi(targetArticle, language);
      setExplanation(result);
    } catch (err: any) {
      setError(err?.message || t('common.errorDesc'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!article) return;
    void runExplanation(article);
    return () => {
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [article?.id, language]);

  if (!article) return null;

  const handleToggleSpeech = () => {
    if (!explanation) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const narration = [
      explanation.simpleHeadline,
      explanation.easySummary,
      explanation.mainDevelopment,
      explanation.potentialImpactOnFarmers,
    ]
      .filter(Boolean)
      .join('. ');
    setSpeaking(true);
    speakText(narration, language, {
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="krishi-news-ai-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopSpeaking();
          onClose();
        }
      }}
    >
      <div className="bg-white w-full sm:max-w-2xl max-h-[92vh] sm:rounded-xl rounded-t-2xl border border-stone-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-stone-200 bg-[#F7FAF8]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#176B4D]">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{t('news.aiModalTitle')}</span>
              <span aria-hidden="true" className="text-stone-400">·</span>
              <span className="text-stone-600 font-normal truncate">{article.sourceName}</span>
            </div>
            <h2
              id="krishi-news-ai-title"
              className="text-base sm:text-lg font-semibold text-stone-900 mt-1 leading-snug line-clamp-2"
            >
              {explanation ? explanation.simpleHeadline : article.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              onClose();
            }}
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/60 transition-colors shrink-0"
            aria-label={t('common.close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto px-5 py-5 space-y-5 flex-1">
          {loading && (
            <div className="py-12 flex flex-col items-center justify-center text-center gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-[#176B4D]" />
              <div>
                <p className="text-sm font-semibold text-stone-900">
                  {t('news.translatingFeed')}
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  {t('news.subtitle')}
                </p>
              </div>
            </div>
          )}

          {error && !loading && (
            <div className="rounded-lg border border-red-200 bg-red-50/70 p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-red-900">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold">{t('common.errorTitle')}</p>
                  <p className="text-xs text-red-700 mt-1">{error}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void runExplanation(article)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#176B4D] text-white hover:bg-[#12553D] transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {t('common.retry')}
                </button>
                <a
                  href={article.canonicalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 transition-colors"
                >
                  {t('news.readFullArticle')}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}

          {explanation && !loading && (
            <>
              {/* Publication Date & Policy Stage Clarity */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200 text-xs text-stone-600">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Calendar className="w-3.5 h-3.5 text-[#176B4D]" />
                  <span>{explanation.articleDateNote}</span>
                  {explanation.policyClarityNote && (
                    <>
                      <span aria-hidden="true" className="text-stone-400">·</span>
                      <span className="font-medium text-stone-800">{explanation.policyClarityNote}</span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleToggleSpeech}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-800 font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  {speaking ? <VolumeX className="w-3.5 h-3.5 text-[#176B4D]" /> : <Volume2 className="w-3.5 h-3.5 text-[#176B4D]" />}
                  {speaking ? t('voice.stopSpeaking') : t('voice.speakResponse')}
                </button>
              </div>

              {/* 1 & 2. Easy-to-Understand Summary */}
              <section className="space-y-1.5">
                <h3 className="text-xs font-semibold tracking-wide text-[#176B4D]">
                  {t('news.aiEasySummary')}
                </h3>
                <p className="text-sm sm:text-[15px] text-stone-800 leading-relaxed">
                  {explanation.easySummary}
                </p>
              </section>

              {/* 3, 4, 5. Core Breakdown Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="p-3.5 rounded-lg bg-stone-50 border border-stone-200/80 space-y-1">
                  <h4 className="text-xs font-semibold text-stone-900">{t('news.aiMainDev')}</h4>
                  <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">
                    {explanation.mainDevelopment}
                  </p>
                </div>

                <div className="p-3.5 rounded-lg bg-stone-50 border border-stone-200/80 space-y-1">
                  <h4 className="text-xs font-semibold text-stone-900">{t('news.aiWhoAffected')}</h4>
                  <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">
                    {explanation.whoIsAffected}
                  </p>
                </div>
              </div>

              {/* Potential Impact on Farmers */}
              <section className="p-4 rounded-lg bg-[#F4FAF6] border border-[#CFE6D8] space-y-1.5">
                <h4 className="text-xs font-semibold text-[#14532D]">
                  {t('news.aiFarmerImpact')}
                </h4>
                <p className="text-sm text-stone-800 leading-relaxed">
                  {explanation.potentialImpactOnFarmers}
                </p>
              </section>

              {/* 6 & 7. Relevant Crops/Regions & Important Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-stone-200">
                <div>
                  <h4 className="text-xs font-semibold text-stone-900 mb-1.5">
                    {t('news.catCrops')} · {t('news.filterAllRegions')}
                  </h4>
                  {explanation.relevantCropsAndRegions.length > 0 ? (
                    <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">
                      {explanation.relevantCropsAndRegions.join(' · ')}
                    </p>
                  ) : (
                    <p className="text-xs text-stone-500">{article.location}</p>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-stone-900 mb-1.5">
                    {t('news.aiDateNote')}
                  </h4>
                  {explanation.importantDates.length > 0 ? (
                    <ul className="space-y-1 text-xs sm:text-sm text-stone-700">
                      {explanation.importantDates.map((d, idx) => (
                        <li key={idx}>• {d}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-stone-500">
                      {formatExactDateTime(article.publishedAt)}
                    </p>
                  )}
                </div>
              </div>

              {/* Confirmed Facts vs Uncertain / Pending Verification */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-stone-200">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#14532D]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{t('news.aiConfirmedFacts')}</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-stone-700 leading-relaxed">
                    {explanation.confirmedFacts.map((fact, idx) => (
                      <li key={idx}>• {fact}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                    <HelpCircle className="w-4 h-4 shrink-0 text-amber-700" />
                    <span>{t('news.aiUncertainNotes')}</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-stone-700 leading-relaxed">
                    {explanation.uncertainOrSpeculative.length > 0 ? (
                      explanation.uncertainOrSpeculative.map((item, idx) => (
                        <li key={idx}>• {item}</li>
                      ))
                    ) : (
                      <li>• {explanation.articleDateNote}</li>
                    )}
                  </ul>
                </div>
              </div>

              {/* Grounding & Attribution Note */}
              <div className="pt-3 border-t border-stone-200 flex items-start gap-2 text-[11px] text-stone-500">
                <ShieldCheck className="w-4 h-4 text-[#176B4D] shrink-0 mt-0.5" />
                <p>
                  {explanation.originalSourceName} · {t('news.aiModalTitle')}
                </p>
              </div>
            </>
          )}
        </div>

        {/* Footer with Original Source Link */}
        <div className="px-5 py-3.5 border-t border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-stone-500 truncate max-w-[55%]">
            {article.sourceName}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                onClose();
              }}
              className="px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-200/70 rounded-lg transition-colors"
            >
              {t('common.close')}
            </button>
            <a
              href={article.canonicalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#176B4D] text-white hover:bg-[#12553D] transition-colors whitespace-nowrap"
            >
              {t('news.readFullArticle')}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
