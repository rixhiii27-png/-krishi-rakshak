import { useState, useMemo, useEffect } from 'react';
import {
  TrendingUp,
  Truck,
  Calculator,
  MapPin,
  Store,
  Building2,
  ArrowUpRight,
  AlertCircle,
} from 'lucide-react';
import type { PriceRecord, Buyer, Market } from '@/lib/market-types';
import type { MarketplaceProduct } from '@/lib/marketplace-firestore';
import { haversineDistanceKm } from '@/lib/market-data-registry';

interface MarketIntelligencePanelProps {
  selectedCrop: string;
  userLocation: {
    latitude: number;
    longitude: number;
    district: string;
    state: string;
  } | null;
  priceRecords: PriceRecord[];
  nearbyMarkets: (Market & { distanceKm?: number })[];
  buyers: Buyer[];
  products: MarketplaceProduct[];
  onOpenPredictor: (crop: string, marketId?: string) => void;
}

interface NetRealizationRow {
  id: string;
  venueName: string;
  venueType: 'APMC Mandi' | 'Institutional Buyer';
  district: string;
  distanceKm: number;
  headlinePricePerQ: number;
  freightPerQ: number;
  feesPerQ: number;
  netPricePerQ: number;
  totalNetInr: number;
}

export function MarketIntelligencePanel({
  selectedCrop,
  userLocation,
  priceRecords,
  nearbyMarkets,
  buyers,
  products,
  onOpenPredictor,
}: MarketIntelligencePanelProps) {
  // Editable farmer cost assumptions (transparently labelled as user-editable estimates)
  const [lotQuintals, setLotQuintals] = useState('20');
  const [freightPerKmPerQ, setFreightPerKmPerQ] = useState('3.5');
  const [loadingHandlingPerQ, setLoadingHandlingPerQ] = useState('45');
  const [mandiFeePct, setMandiFeePct] = useState('2.0');

  const [quickForecast, setQuickForecast] = useState<{
    predictedEndPrice: number;
    expectedChangePct: number;
    trendDirection: string;
    selectedModel: string;
    dataOrigin: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const primaryMarket = nearbyMarkets[0];
    fetch('/api/market/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        crop: selectedCrop,
        marketId: primaryMarket?.marketId,
        district: primaryMarket?.district || userLocation?.district,
        state: primaryMarket?.state || userLocation?.state,
        horizonDays: 15,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && data.status === 'ok') {
          setQuickForecast({
            predictedEndPrice: data.predictedEndPrice,
            expectedChangePct: data.expectedChangePct,
            trendDirection: data.trendDirection,
            selectedModel: data.selectedModel,
            dataOrigin: data.dataOrigin,
          });
        }
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, [selectedCrop, nearbyMarkets, userLocation?.district, userLocation?.state]);

  const qty = Math.max(1, Number(lotQuintals) || 1);
  const freightRate = Math.max(0, Number(freightPerKmPerQ) || 0);
  const handlingCost = Math.max(0, Number(loadingHandlingPerQ) || 0);
  const feePct = Math.max(0, Math.min(15, Number(mandiFeePct) || 0));

  // Compute transport-cost-adjusted Net Realization across mandis + institutional buyers
  const realizationRows: NetRealizationRow[] = useMemo(() => {
    const rows: NetRealizationRow[] = [];

    for (const rec of priceRecords) {
      const matchedMandi = nearbyMarkets.find((m) => m.marketId === rec.marketId);
      const distanceKm =
        typeof rec.distanceKm === 'number'
          ? rec.distanceKm
          : matchedMandi?.distanceKm ??
            (userLocation && matchedMandi
              ? haversineDistanceKm(
                  userLocation.latitude,
                  userLocation.longitude,
                  matchedMandi.latitude,
                  matchedMandi.longitude,
                )
              : 65);

      const freightPerQ = Math.round(distanceKm * freightRate);
      const feesPerQ = Math.round(handlingCost + (rec.modalPrice * feePct) / 100);
      const netPricePerQ = Math.max(0, Math.round(rec.modalPrice - freightPerQ - feesPerQ));

      rows.push({
        id: rec.marketId,
        venueName: rec.marketName,
        venueType: 'APMC Mandi',
        district: `${rec.district}, ${rec.state}`,
        distanceKm: Math.round(distanceKm),
        headlinePricePerQ: rec.modalPrice,
        freightPerQ,
        feesPerQ,
        netPricePerQ,
        totalNetInr: Math.round(netPricePerQ * qty),
      });
    }

    for (const buyer of buyers.slice(0, 4)) {
      const nums = (buyer.offeredPriceRange || '').match(/\d[\d,]*/g);
      if (!nums || nums.length === 0) continue;
      const parsedPrices = nums.map((n) => Number(n.replace(/,/g, ''))).filter((n) => n > 0);
      if (parsedPrices.length === 0) continue;
      const midPrice = Math.round(parsedPrices.reduce((a, b) => a + b, 0) / parsedPrices.length);
      const distanceKm = buyer.distanceKm ?? 50;
      const freightPerQ = Math.round(distanceKm * freightRate);
      // Direct FPO/processor typically avoids APMC commission fee, keeps handling
      const feesPerQ = Math.round(handlingCost);
      const netPricePerQ = Math.max(0, Math.round(midPrice - freightPerQ - feesPerQ));

      rows.push({
        id: buyer.id,
        venueName: buyer.companyName,
        venueType: 'Institutional Buyer',
        district: `${buyer.location.district}, ${buyer.location.state}`,
        distanceKm: Math.round(distanceKm),
        headlinePricePerQ: midPrice,
        freightPerQ,
        feesPerQ,
        netPricePerQ,
        totalNetInr: Math.round(netPricePerQ * qty),
      });
    }

    return rows.sort((a, b) => b.netPricePerQ - a.netPricePerQ);
  }, [priceRecords, nearbyMarkets, buyers, userLocation, freightRate, handlingCost, feePct, qty]);

  const highestHeadline = useMemo(() => {
    if (realizationRows.length === 0) return null;
    return [...realizationRows].sort((a, b) => b.headlinePricePerQ - a.headlinePricePerQ)[0];
  }, [realizationRows]);

  const bestNetVenue = realizationRows[0] || null;

  const matchingSellerListings = useMemo(() => {
    const norm = selectedCrop.toLowerCase().split('(')[0].trim();
    return products
      .filter((p) => p.name.toLowerCase().includes(norm) || p.category.toLowerCase().includes(norm))
      .slice(0, 4);
  }, [products, selectedCrop]);

  return (
    <div className="space-y-5">
      {/* Intelligence Header Banner */}
      <section className="rounded-2xl border border-[#176B4D]/30 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#176B4D] uppercase">
              KRISHI MARKET INTELLIGENCE
            </p>
            <h2 className="mt-0.5 text-xl font-bold text-[#14261E]">
              Transport-Adjusted Selling & Procurement Intelligence · {selectedCrop}
            </h2>
            <p className="mt-1 max-w-2xl text-xs text-[#556B60]">
              Compares nearby APMC mandis, active farmer listings, institutional buyer offers, and our 15-day statistical price forecast — ranked by estimated Net Realization after freight & handling, not raw headline price.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenPredictor(selectedCrop, bestNetVenue?.id)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#176B4D] px-4 text-xs font-semibold text-white hover:bg-[#12563E]"
          >
            <TrendingUp className="h-4 w-4" />
            Full Price Predictor
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 3 Decision Summary Cards */}
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-[#BFE0CE] bg-[#EAF5EF]/60 p-4">
            <span className="text-[11px] font-semibold text-[#144D38] uppercase">
              Best Est. Net Realization
            </span>
            <p className="mt-1 text-xl font-bold text-[#176B4D] tabular-nums">
              {bestNetVenue ? `₹${bestNetVenue.netPricePerQ.toLocaleString('en-IN')}/q` : '—'}
            </p>
            <p className="mt-0.5 text-xs text-[#2A4237]">
              {bestNetVenue
                ? `${bestNetVenue.venueName} (${bestNetVenue.distanceKm} km · Net ₹${bestNetVenue.totalNetInr.toLocaleString('en-IN')} for ${qty}q)`
                : 'No nearby venues found within radius'}
            </p>
          </div>

          <div className="rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] p-4">
            <span className="text-[11px] font-semibold text-[#5E7469] uppercase">
              Highest Headline Price
            </span>
            <p className="mt-1 text-xl font-bold text-[#14261E] tabular-nums">
              {highestHeadline ? `₹${highestHeadline.headlinePricePerQ.toLocaleString('en-IN')}/q` : '—'}
            </p>
            <p className="mt-0.5 text-xs text-[#556B60]">
              {highestHeadline && bestNetVenue && highestHeadline.id !== bestNetVenue.id
                ? `${highestHeadline.venueName} (${highestHeadline.distanceKm} km) nets ₹${highestHeadline.netPricePerQ.toLocaleString('en-IN')}/q after freight`
                : highestHeadline
                ? `${highestHeadline.venueName} (${highestHeadline.distanceKm} km)`
                : 'Select crop & location'}
            </p>
          </div>

          <div className="rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] p-4">
            <span className="text-[11px] font-semibold text-[#5E7469] uppercase">
              15-Day Statistical Forecast
            </span>
            <p className="mt-1 text-xl font-bold text-[#14261E] tabular-nums">
              {quickForecast
                ? `₹${quickForecast.predictedEndPrice.toLocaleString('en-IN')}/q (${quickForecast.expectedChangePct >= 0 ? '+' : ''}${quickForecast.expectedChangePct}%)`
                : 'Calculating...'}
            </p>
            <p className="mt-0.5 truncate text-xs text-[#556B60]">
              {quickForecast
                ? `${quickForecast.selectedModel} · ${quickForecast.trendDirection}`
                : 'Walk-forward statistical model'}
            </p>
          </div>
        </div>
      </section>

      {/* Editable Transport & Handling Cost Calculator */}
      <section className="rounded-2xl border border-[#DCE5DD] bg-white p-5">
        <div className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-[#176B4D]" />
          <h3 className="text-sm font-bold text-[#14261E]">
            Transport & Mandi Cost Assumptions (Editable Farmer Estimates)
          </h3>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#395146]">
              Lot Quantity (Quintals)
            </label>
            <input
              type="number"
              min="1"
              value={lotQuintals}
              onChange={(e) => setLotQuintals(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#395146]">
              Freight (₹ / km / quintal)
            </label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={freightPerKmPerQ}
              onChange={(e) => setFreightPerKmPerQ(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#395146]">
              Loading & Hamali (₹ / q)
            </label>
            <input
              type="number"
              min="0"
              value={loadingHandlingPerQ}
              onChange={(e) => setLoadingHandlingPerQ(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#395146]">
              APMC Fee / Commission (%)
            </label>
            <input
              type="number"
              min="0"
              max="15"
              step="0.5"
              value={mandiFeePct}
              onChange={(e) => setMandiFeePct(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm tabular-nums"
            />
          </div>
        </div>

        {/* Comparison Table Sorted by Net Realization */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5ECE6] bg-[#FAFBF9] text-[11px] font-semibold text-[#5E7469] uppercase">
              <tr>
                <th className="px-3 py-2.5">Selling Venue</th>
                <th className="px-3 py-2.5 text-right">Distance</th>
                <th className="px-3 py-2.5 text-right">Headline ₹/q</th>
                <th className="px-3 py-2.5 text-right">Est. Freight</th>
                <th className="px-3 py-2.5 text-right">Fees & Hamali</th>
                <th className="px-3 py-2.5 text-right">Net ₹/q</th>
                <th className="px-3 py-2.5 text-right">Total Net ({qty}q)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3EF]">
              {realizationRows.slice(0, 10).map((row, idx) => (
                <tr key={row.id} className={idx === 0 ? 'bg-[#EAF5EF]/60 font-semibold' : ''}>
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-1.5 text-[#14261E]">
                      {row.venueType === 'APMC Mandi' ? (
                        <Store className="h-3.5 w-3.5 shrink-0 text-[#176B4D]" />
                      ) : (
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-[#3B5998]" />
                      )}
                      {row.venueName}
                    </span>
                    <span className="text-[11px] font-normal text-[#5E7469]">
                      {row.venueType} · {row.district}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-[#395146]">
                    {row.distanceKm} km
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    ₹{row.headlinePricePerQ.toLocaleString('en-IN')}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-[#9A5B13]">
                    -₹{row.freightPerQ.toLocaleString('en-IN')}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-[#9A5B13]">
                    -₹{row.feesPerQ.toLocaleString('en-IN')}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums text-[#176B4D]">
                    ₹{row.netPricePerQ.toLocaleString('en-IN')}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums text-[#14261E]">
                    ₹{row.totalNetInr.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-3 flex items-start gap-1.5 text-[11px] text-[#5E7469]">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Higher headline price does not always mean higher farmer profit. Adjust freight, hamali, and commission rates above to match your local transport quote before dispatching produce.
          </span>
        </p>
      </section>

      {/* Active Direct Farmer Listings for Comparison */}
      <section className="rounded-2xl border border-[#DCE5DD] bg-white p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-[#14261E]">
          <Truck className="h-4 w-4 text-[#176B4D]" />
          Active Marketplace Seller Quotes for {selectedCrop} ({matchingSellerListings.length})
        </h3>
        {matchingSellerListings.length === 0 ? (
          <p className="mt-2 text-xs text-[#5E7469]">
            No active direct-seller listings found matching {selectedCrop}. Farmers can list this crop directly in the Sell Products tab.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {matchingSellerListings.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-[#E5ECE6] bg-[#FAFBF9] p-3.5"
              >
                <div>
                  <strong className="block text-sm text-[#14261E]">{p.name}</strong>
                  <span className="flex items-center gap-1 text-xs text-[#556B60]">
                    <MapPin className="h-3 w-3 text-[#176B4D]" />
                    {p.district}, {p.state} · {p.qualityGrade} · {p.sellerName}
                  </span>
                </div>
                <div className="text-right">
                  <strong className="block text-sm text-[#176B4D] tabular-nums">
                    ₹{p.pricePerUnit.toLocaleString('en-IN')} / {p.unit}
                  </strong>
                  <span className="text-[11px] text-[#5E7469] tabular-nums">
                    {p.quantityAvailable} {p.unit}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
