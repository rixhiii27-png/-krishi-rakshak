import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { TrendingUp, Info, Calendar } from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { marketService } from '@/lib/market-service';
import type { PriceHistoryResponse } from '@/lib/market-types';

interface PriceTrendChartProps {
  crop: string;
  marketId?: string;
  marketName?: string;
}

export function PriceTrendChart({ crop, marketId, marketName }: PriceTrendChartProps) {
  const { t } = useI18n();
  const [days, setDays] = useState<7 | 14 | 30>(14);
  const [history, setHistory] = useState<PriceHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    marketService
      .getPriceHistory({ crop, marketId, days })
      .then((res) => {
        if (active) setHistory(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [crop, marketId, days]);

  const latest = history?.series[history.series.length - 1];
  const earliest = history?.series[0];
  const delta =
    latest && earliest && earliest.modalPrice > 0
      ? Math.round(((latest.modalPrice - earliest.modalPrice) / earliest.modalPrice) * 100)
      : 0;

  return (
    <section className="rounded-2xl border border-[#DCE5DD] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[#176B4D] uppercase">
            {t('mkt.priceChartTitle')}
          </p>
          <h3 className="mt-0.5 text-lg font-bold text-[#14261E]">
            {crop} · {marketName || history?.marketName || 'APMC Benchmark'}
          </h3>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-[#556B60]">
            <Info className="h-3.5 w-3.5 shrink-0 text-[#9A6B22]" />
            <span>{history?.dataLabel || t('mkt.priceSourceRef')}</span>
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[#DCE5DD] bg-[#F7F5ED] p-1">
          {([7, 14, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                days === d
                  ? 'bg-[#176B4D] text-white'
                  : 'text-[#395146] hover:bg-white'
              }`}
            >
              {d === 7 ? t('mkt.days7') : d === 14 ? t('mkt.days14') : t('mkt.days30')}
            </button>
          ))}
        </div>
      </div>

      {latest && (
        <div className="mt-4 grid grid-cols-3 gap-3 border-y border-[#E9EFEA] py-3">
          <div>
            <span className="block text-[11px] font-medium text-[#5E7469]">
              {t('mkt.minPrice')}
            </span>
            <span className="mt-0.5 block text-base font-bold text-[#1B3328] tabular-nums">
              ₹{latest.minPrice.toLocaleString('en-IN')}
            </span>
          </div>
          <div>
            <span className="block text-[11px] font-medium text-[#5E7469]">
              {t('mkt.modalPrice')}
            </span>
            <span className="mt-0.5 flex items-center gap-1.5 text-base font-bold text-[#176B4D] tabular-nums">
              ₹{latest.modalPrice.toLocaleString('en-IN')}
              <span
                className={`text-xs font-semibold ${
                  delta >= 0 ? 'text-[#176B4D]' : 'text-[#B24020]'
                }`}
              >
                {delta >= 0 ? `+${delta}%` : `${delta}%`}
              </span>
            </span>
          </div>
          <div>
            <span className="block text-[11px] font-medium text-[#5E7469]">
              {t('mkt.maxPrice')}
            </span>
            <span className="mt-0.5 block text-base font-bold text-[#1B3328] tabular-nums">
              ₹{latest.maxPrice.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      )}

      <div className="mt-4 h-[230px] w-full">
        {loading ? (
          <div className="h-full w-full animate-pulse rounded-xl bg-[#F2F5F2]" />
        ) : history && history.series.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={history.series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="modalFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#176B4D" stopOpacity={0.24} />
                  <stop offset="95%" stopColor="#176B4D" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5ECE6" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#556B60' }}
                axisLine={{ stroke: '#DCE5DD' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#556B60' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `₹${v}`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#DCE5DD',
                  borderRadius: 12,
                  fontSize: 12,
                }}
                formatter={(value: number, name: string) => [
                  `₹${Number(value).toLocaleString('en-IN')}`,
                  name === 'modalPrice'
                    ? t('mkt.modalPrice')
                    : name === 'maxPrice'
                    ? t('mkt.maxPrice')
                    : t('mkt.minPrice'),
                ]}
              />
              <Area
                type="monotone"
                dataKey="maxPrice"
                stroke="#B88732"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="none"
              />
              <Area
                type="monotone"
                dataKey="modalPrice"
                stroke="#176B4D"
                strokeWidth={2.5}
                fill="url(#modalFill)"
              />
              <Area
                type="monotone"
                dataKey="minPrice"
                stroke="#6C8579"
                strokeWidth={1.5}
                strokeDasharray="3 3"
                fill="none"
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full flex-col items-center justify-center text-sm text-[#5E7469]">
            <Calendar className="mb-2 h-5 w-5" />
            <span>{t('mkt.noProductsFound')}</span>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5E7469]">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-[#176B4D]" />
            {t('mkt.modalPrice')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-[#B88732]" />
            {t('mkt.maxPrice')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-[#6C8579]" />
            {t('mkt.minPrice')}
          </span>
        </div>
        <span className="flex items-center gap-1 font-medium">
          <TrendingUp className="h-3.5 w-3.5 text-[#176B4D]" />
          {history?.unit || '₹ / quintal'}
        </span>
      </div>
    </section>
  );
}
