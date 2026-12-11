import { useState, useEffect } from 'react';
import {
  TrendingUp,
  Scale,
  PackageCheck,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { useLocationService } from '@/components/location-context';
import { geminiClient, type MarketSellingAdvice } from '@/lib/gemini-client';

interface GeminiMarketCardProps {
  cropName: string;
  prices?: any[];
}

export function GeminiMarketCard({ cropName, prices = [] }: GeminiMarketCardProps) {
  const { t, language } = useI18n();
  const { location } = useLocationService();
  const [advice, setAdvice] = useState<MarketSellingAdvice | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadAdvice = async (forceRefresh = false) => {
    if (!cropName) return;

    const locationStr = location
      ? [location.district, location.state].filter(Boolean).join(', ')
      : undefined;

    const cacheKey = `croplens-market-intel-${cropName.toLowerCase().trim()}-${language}-${locationStr || 'default'}`;

    if (!forceRefresh) {
      try {
        const cached = sessionStorage.getItem(cacheKey);
        if (cached) {
          setAdvice(JSON.parse(cached));
          setLoading(false);
          return;
        }
      } catch {
        // Cache miss
      }
    }

    setLoading(true);
    setError('');

    try {
      const res = await geminiClient.getMarketAdvice({
        cropName,
        prices,
        location: locationStr,
        language,
      });
      setAdvice(res);
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify(res));
      } catch {
        // ignore storage quota
      }
    } catch (err: any) {
      setError(
        err?.message ||
          'Market selling intelligence is currently generating. Using standard mandi guidance.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdvice(false);
  }, [cropName, language, location?.state, location?.district]);

  return (
    <section className="mt-4 rounded-2xl border border-[#DCE5DD] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[#176B4D] uppercase">
            {t('mkt.aiCardTitle')}
          </p>
          <h2 className="mt-0.5 text-lg font-bold text-[#14261E]">
            {cropName}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => loadAdvice(true)}
          disabled={loading}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DCE5DD] bg-[#F7F5ED] px-3 text-xs font-semibold text-[#1B3328] hover:bg-white disabled:opacity-50"
          data-testid="button-refresh-gemini-market"
        >
          <RotateCcw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t('mkt.aiCardBtn')}
        </button>
      </div>

      {loading && !advice && (
        <div className="mt-4 space-y-2">
          <div className="h-24 w-full animate-pulse rounded-xl bg-[#F2F5F2]" />
          <p className="text-xs text-[#556B60]">{t('mkt.aiAnalyzing')}</p>
        </div>
      )}

      {error && !advice && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#F2C6B8] bg-[#FFF5F2] p-3 text-xs text-[#992F1A]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {advice && (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-[#E5ECE6] bg-[#FAFBF9] p-3.5">
              <strong className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#14261E] uppercase">
                <TrendingUp className="h-4 w-4 text-[#176B4D]" />
                {t('mkt.aiCardPriceSpread')}
              </strong>
              <p className="text-sm leading-relaxed text-[#395146]">{advice.priceTrendInsight}</p>
            </div>

            <div className="rounded-xl border border-[#CFE4D8] bg-[#F4FAF6] p-3.5">
              <strong className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#176B4D] uppercase">
                <Scale className="h-4 w-4" />
                {t('mkt.aiCardStrategy')}
              </strong>
              <p className="text-sm leading-relaxed text-[#1B3A2C]">{advice.sellingStrategy}</p>
            </div>
          </div>

          <div className="rounded-xl border border-[#E5ECE6] bg-white p-3.5">
            <strong className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#14261E] uppercase">
              <PackageCheck className="h-4 w-4 text-[#176B4D]" />
              {t('mkt.aiCardPostHarvest')}
            </strong>
            <p className="text-sm leading-relaxed text-[#395146]">{advice.postHarvestCare}</p>
          </div>

          {advice.negotiationTips.length > 0 && (
            <div className="rounded-xl border border-[#E5ECE6] bg-[#FAFBF9] p-3.5">
              <strong className="mb-1.5 block text-xs font-bold text-[#2A4237] uppercase">
                {t('mkt.aiCardNegotiation')}
              </strong>
              <ul className="space-y-1 text-sm text-[#395146]">
                {advice.negotiationTips.map((tip, i) => (
                  <li key={i}>• {tip}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-xs italic text-[#5E7469]">
            {advice.disclaimer || t('mkt.aiCardDisclaimer')}
          </p>
        </div>
      )}
    </section>
  );
}
