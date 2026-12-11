import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Market, PriceRecord, Buyer } from '@/lib/market-types';
import type { MarketplaceProduct } from '@/lib/marketplace-firestore';
import { MapPin, Layers, Navigation, AlertTriangle } from 'lucide-react';

interface MarketplaceMapProps {
  userLocation: {
    latitude: number;
    longitude: number;
    placeName: string;
    district: string;
    state: string;
    source?: string;
    accuracy?: number | null;
  };
  nearbyMarkets: (Market & { distanceKm?: number })[];
  priceRecords?: PriceRecord[];
  buyers?: Buyer[];
  products?: MarketplaceProduct[];
  radiusKm?: number;
  selectedMarketId?: string;
  onSelectMarket?: (marketId: string) => void;
  onSelectBuyer?: (buyer: Buyer) => void;
  onSelectProduct?: (product: MarketplaceProduct) => void;
  selectedCrop?: string;
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function directionsUrl(fromLat: number, fromLng: number, toLat: number, toLng: number): string {
  return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${fromLat.toFixed(4)}%2C${fromLng.toFixed(4)}%3B${toLat.toFixed(4)}%2C${toLng.toFixed(4)}`;
}

export function MarketplaceMap({
  userLocation,
  nearbyMarkets,
  priceRecords = [],
  buyers = [],
  products = [],
  radiusKm = 100,
  selectedMarketId,
  onSelectMarket,
  onSelectBuyer,
  onSelectProduct,
  selectedCrop = 'Tomato',
}: MarketplaceMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const [filterLayer, setFilterLayer] = useState<'all' | 'markets' | 'sellers' | 'buyers'>('all');
  const [tileErrorCount, setTileErrorCount] = useState(0);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const initialZoom = radiusKm <= 25 ? 11 : radiusKm <= 100 ? 9 : 7;
      const map = L.map(mapContainerRef.current, {
        center: [userLocation.latitude, userLocation.longitude],
        zoom: initialZoom,
        scrollWheelZoom: false,
        attributionControl: false,
      });

      const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '© OpenStreetMap contributors',
      });
      tiles.on('tileerror', () => {
        setTileErrorCount((c) => c + 1);
      });
      tiles.addTo(map);

      L.control.attribution({ position: 'bottomright', prefix: 'OpenStreetMap' }).addTo(map);

      const layerGroup = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
      layerGroupRef.current = layerGroup;
    } else {
      const zoom = radiusKm <= 25 ? 11 : radiusKm <= 100 ? 9 : 7;
      mapInstanceRef.current.setView([userLocation.latitude, userLocation.longitude], zoom);
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (mapInstanceRef.current) {
      const zoom = radiusKm <= 25 ? 11 : radiusKm <= 100 ? 9 : 7;
      mapInstanceRef.current.setView([userLocation.latitude, userLocation.longitude], zoom);
    }
  }, [userLocation.latitude, userLocation.longitude, radiusKm]);

  // Update map markers whenever markers or filters change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    // 1. User Location Pin + Selected Search Radius Ring
    const farmerIcon = L.divIcon({
      className: 'custom-farmer-pin',
      html: `
        <div style="
          background: #15803d;
          color: white;
          padding: 6px 10px;
          border-radius: 20px;
          font-weight: 700;
          font-size: 11px;
          box-shadow: 0 4px 12px rgba(0,0,0,0.25);
          display: flex;
          align-items: center;
          gap: 5px;
          border: 2px solid white;
          white-space: nowrap;
        ">
          <span>📍</span>
          <span>${escapeHtml(userLocation.placeName || userLocation.district)}</span>
        </div>
      `,
      iconSize: [120, 32],
      iconAnchor: [60, 16],
    });

    const farmerMarker = L.marker([userLocation.latitude, userLocation.longitude], {
      icon: farmerIcon,
      zIndexOffset: 1000,
    }).addTo(layerGroup);

    farmerMarker.bindPopup(`
      <div style="padding: 6px; font-family: inherit;">
        <strong style="color: #15803d; display: block; margin-bottom: 2px;">Your Location (${escapeHtml(userLocation.district)})</strong>
        <p style="margin: 0; font-size: 12px; color: #4b5563;">
          ${escapeHtml(userLocation.placeName)}, ${escapeHtml(userLocation.state)}
        </p>
        <span style="display: inline-block; margin-top: 4px; font-size: 10px; background: #ecfdf5; color: #065f46; padding: 2px 6px; border-radius: 4px;">
          Privacy Mode: Exact home address is never broadcast
        </span>
      </div>
    `);

    if (radiusKm > 0 && radiusKm <= 250) {
      L.circle([userLocation.latitude, userLocation.longitude], {
        color: '#176B4D',
        fillColor: '#22c55e',
        fillOpacity: 0.08,
        radius: radiusKm * 1000,
        weight: 1.5,
        dashArray: '5, 6',
      }).addTo(layerGroup);
    }

    // 2. APMC Mandi Markers
    if (filterLayer === 'all' || filterLayer === 'markets') {
      nearbyMarkets.forEach((market) => {
        const isSelected = selectedMarketId === market.marketId;
        const matchedPrice = priceRecords.find((p) => p.marketId === market.marketId);
        const priceLabel = matchedPrice ? `₹${matchedPrice.modalPrice.toLocaleString('en-IN')}` : '';
        const dirHref = directionsUrl(
          userLocation.latitude,
          userLocation.longitude,
          market.latitude,
          market.longitude,
        );

        const mandiIcon = L.divIcon({
          className: 'custom-mandi-pin',
          html: `
            <div style="
              background: ${isSelected ? '#b45309' : '#047857'};
              color: white;
              padding: 5px 8px;
              border-radius: 8px;
              font-weight: 700;
              font-size: 11px;
              box-shadow: 0 3px 10px rgba(0,0,0,0.22);
              display: flex;
              flex-direction: column;
              align-items: center;
              border: 2px solid ${isSelected ? '#fde047' : '#ffffff'};
              cursor: pointer;
              white-space: nowrap;
            ">
              <span style="font-size: 10px; opacity: 0.9;">🏛️ Mandi ${market.distanceKm ? `(${Math.round(market.distanceKm)}km)` : ''}</span>
              <strong style="font-size: 11px;">${escapeHtml(priceLabel || market.marketName.slice(0, 14))}</strong>
            </div>
          `,
          iconSize: [115, 42],
          iconAnchor: [57, 21],
        });

        const marker = L.marker([market.latitude, market.longitude], { icon: mandiIcon }).addTo(layerGroup);
        marker.on('click', () => onSelectMarket?.(market.marketId));

        marker.bindPopup(`
          <div style="padding: 6px; font-family: inherit; min-width: 195px;">
            <span style="font-size: 10px; color: #047857; font-weight: 600; text-transform: uppercase;">
              ${escapeHtml(market.marketType)}
            </span>
            <strong style="display: block; font-size: 13px; color: #111827; margin-top: 2px;">
              ${escapeHtml(market.marketName)}
            </strong>
            <p style="margin: 3px 0 6px 0; font-size: 11px; color: #6b7280;">
              ${escapeHtml(market.district)}, ${escapeHtml(market.state)} · ${market.distanceKm?.toFixed(1) || 0} km away
            </p>
            ${
              matchedPrice
                ? `<div style="background: #f0fdf4; border: 1px solid #bbf7d0; padding: 5px 8px; border-radius: 6px; margin-bottom: 6px;">
                    <div style="font-size: 10px; color: #166534;">${escapeHtml(matchedPrice.crop)} Modal Rate:</div>
                    <strong style="font-size: 14px; color: #15803d;">₹${matchedPrice.modalPrice.toLocaleString('en-IN')}</strong>
                    <span style="font-size: 10px; color: #6b7280;"> (₹${matchedPrice.minimumPrice}–₹${matchedPrice.maximumPrice})</span>
                  </div>`
                : ''
            }
            <a href="${dirHref}" target="_blank" rel="noopener noreferrer"
              style="display:inline-block;margin-top:4px;font-size:11px;font-weight:700;color:#176B4D;text-decoration:underline;">
              Open Route Directions &rarr;
            </a>
          </div>
        `);
      });
    }

    // 3. Privacy-Safe Approximate Seller Listing Markers (district-level rounded coords)
    if (filterLayer === 'all' || filterLayer === 'sellers') {
      products.forEach((product) => {
        if (typeof product.approxLat !== 'number' || typeof product.approxLng !== 'number') return;
        const safeLat = Number(product.approxLat.toFixed(2));
        const safeLng = Number(product.approxLng.toFixed(2));
        const dirHref = directionsUrl(userLocation.latitude, userLocation.longitude, safeLat, safeLng);

        const sellerIcon = L.divIcon({
          className: 'custom-seller-pin',
          html: `
            <div style="
              background: #9A5B13;
              color: white;
              padding: 4px 8px;
              border-radius: 8px;
              font-weight: 700;
              font-size: 10px;
              box-shadow: 0 3px 8px rgba(0,0,0,0.22);
              display: flex;
              flex-direction: column;
              align-items: center;
              border: 1.5px solid white;
              cursor: pointer;
              white-space: nowrap;
            ">
              <span>🌾 ${escapeHtml(product.name.slice(0, 14))}</span>
              <strong>₹${product.pricePerUnit.toLocaleString('en-IN')}/${escapeHtml(product.unit)}</strong>
            </div>
          `,
          iconSize: [110, 38],
          iconAnchor: [55, 19],
        });

        const sellerMarker = L.marker([safeLat, safeLng], { icon: sellerIcon }).addTo(layerGroup);
        sellerMarker.on('click', () => onSelectProduct?.(product));
        sellerMarker.bindPopup(`
          <div style="padding: 6px; font-family: inherit; min-width: 190px;">
            <span style="font-size: 10px; color: #9A5B13; font-weight: 700; text-transform: uppercase;">
              Seller Listing (Approx. District Area)
            </span>
            <strong style="display: block; font-size: 13px; color: #111827; margin-top: 2px;">
              ${escapeHtml(product.name)}
            </strong>
            <p style="margin: 2px 0 6px 0; font-size: 11px; color: #6b7280;">
              ${escapeHtml(product.sellerName)} · ${escapeHtml(product.district)}, ${escapeHtml(product.state)}
            </p>
            <div style="background: #fffbeb; border: 1px solid #fde68a; padding: 5px 8px; border-radius: 6px; margin-bottom: 6px; font-size: 11px;">
              <strong>₹${product.pricePerUnit.toLocaleString('en-IN')} / ${escapeHtml(product.unit)}</strong>
              <div>Qty: ${product.quantityAvailable} ${escapeHtml(product.unit)} · ${escapeHtml(product.qualityGrade)}</div>
            </div>
            <a href="${dirHref}" target="_blank" rel="noopener noreferrer"
              style="display:inline-block;font-size:11px;font-weight:700;color:#9A5B13;text-decoration:underline;">
              Approximate Area Directions &rarr;
            </a>
          </div>
        `);
      });
    }

    // 4. Institutional Buyer / FPO Hub Markers
    if (filterLayer === 'all' || filterLayer === 'buyers') {
      buyers.forEach((buyer) => {
        const isFPO = buyer.verificationStatus === 'verified_fpo';
        const isProcessor = buyer.verificationStatus === 'verified_processor';
        const dirHref = directionsUrl(
          userLocation.latitude,
          userLocation.longitude,
          buyer.location.latitude,
          buyer.location.longitude,
        );

        const buyerIcon = L.divIcon({
          className: 'custom-buyer-pin',
          html: `
            <div style="
              background: ${isFPO ? '#4338ca' : isProcessor ? '#0369a1' : '#475569'};
              color: white;
              padding: 4px 8px;
              border-radius: 8px;
              font-weight: 600;
              font-size: 10px;
              box-shadow: 0 3px 8px rgba(0,0,0,0.2);
              display: flex;
              flex-direction: column;
              align-items: center;
              border: 1.5px solid white;
              cursor: pointer;
              white-space: nowrap;
            ">
              <span>${isFPO ? '🤝 FPO Buyer' : '🏭 Processor'}</span>
              <strong>${escapeHtml(buyer.cropWanted)}: ${escapeHtml(buyer.offeredPriceRange.split('-')[0])}</strong>
            </div>
          `,
          iconSize: [115, 38],
          iconAnchor: [57, 19],
        });

        const buyerMarker = L.marker([buyer.location.latitude, buyer.location.longitude], {
          icon: buyerIcon,
        }).addTo(layerGroup);

        buyerMarker.on('click', () => onSelectBuyer?.(buyer));

        buyerMarker.bindPopup(`
          <div style="padding: 6px; font-family: inherit; min-width: 200px;">
            <span style="font-size: 10px; background: #e0e7ff; color: #3730a3; padding: 2px 6px; border-radius: 4px; font-weight: 600;">
              ${escapeHtml(buyer.verificationStatus.replace(/_/g, ' ').toUpperCase())}
            </span>
            <strong style="display: block; font-size: 13px; color: #111827; margin-top: 3px;">${escapeHtml(buyer.companyName)}</strong>
            <p style="margin: 2px 0 6px 0; font-size: 11px; color: #6b7280;">
              ${escapeHtml(buyer.location.placeName)}, ${escapeHtml(buyer.location.district)} · ${buyer.distanceKm?.toFixed(1) || 0} km away
            </p>
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 6px; border-radius: 6px; margin-bottom: 6px; font-size: 11px;">
              <div><strong>Wanted:</strong> ${escapeHtml(buyer.cropWanted)} (${escapeHtml(buyer.requiredQuantity)})</div>
              <div><strong>Offer:</strong> ${escapeHtml(buyer.offeredPriceRange)}</div>
            </div>
            <a href="${dirHref}" target="_blank" rel="noopener noreferrer"
              style="display:inline-block;font-size:11px;font-weight:700;color:#4338ca;text-decoration:underline;">
              Open Directions &rarr;
            </a>
          </div>
        `);
      });
    }
  }, [
    userLocation,
    nearbyMarkets,
    priceRecords,
    buyers,
    products,
    radiusKm,
    selectedMarketId,
    filterLayer,
    onSelectMarket,
    onSelectBuyer,
    onSelectProduct,
  ]);

  const recenter = () => {
    if (mapInstanceRef.current) {
      const zoom = radiusKm <= 25 ? 11 : radiusKm <= 100 ? 9 : 7;
      mapInstanceRef.current.setView([userLocation.latitude, userLocation.longitude], zoom);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-[#DCE5DD] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5ECE6] bg-[#FAFBF9] px-4 py-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#176B4D]" />
          <span className="text-xs font-bold text-[#14261E]">
            GPS Agricultural Map · {selectedCrop} (Radius: {radiusKm >= 2000 ? 'All India' : `${radiusKm} km`})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'All Pins'],
              ['markets', `Mandis (${nearbyMarkets.length})`],
              ['sellers', `Sellers (${products.filter((p) => typeof p.approxLat === 'number').length})`],
              ['buyers', `Buyers (${buyers.length})`],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilterLayer(val)}
              className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                filterLayer === val
                  ? 'bg-[#176B4D] text-white'
                  : 'border border-[#DCE5DD] bg-white text-[#2A4237] hover:bg-[#F7F5ED]'
              }`}
            >
              {label}
            </button>
          ))}

          <button
            type="button"
            onClick={recenter}
            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#DCE5DD] bg-white px-2.5 text-[11px] font-semibold text-[#14261E] hover:bg-[#F7F5ED]"
          >
            <MapPin className="h-3 w-3 text-[#176B4D]" /> My Area
          </button>
        </div>
      </div>

      {tileErrorCount > 3 && (
        <div className="flex items-center gap-2 border-b border-[#F2C6B8] bg-[#FFF5F2] px-4 py-2 text-xs text-[#992F1A]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Map tiles could not load (offline or restricted network). Use the distance-sorted directions list below.
          </span>
        </div>
      )}

      <div ref={mapContainerRef} className="z-1 h-[360px] w-full" />

      {/* Quick Directions Fallback Bar */}
      {nearbyMarkets.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[#E5ECE6] bg-[#FAFBF9] px-4 py-2.5 text-[11px]">
          <span className="font-semibold text-[#5E7469]">Nearest Directions:</span>
          {nearbyMarkets.slice(0, 3).map((m) => (
            <a
              key={m.marketId}
              href={directionsUrl(userLocation.latitude, userLocation.longitude, m.latitude, m.longitude)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5DD] bg-white px-2.5 py-1 font-semibold text-[#176B4D] hover:bg-[#EAF5EF]"
            >
              <Navigation className="h-3 w-3" />
              {m.district} APMC ({Math.round(m.distanceKm ?? 0)} km)
            </a>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5ECE6] bg-white px-4 py-2 text-[11px] text-[#5E7469]">
        <span>
          Privacy Protection: Seller pins show rounded approximate district coordinates only; exact private addresses are never exposed.
        </span>
        <span>Map data © OpenStreetMap contributors</span>
      </div>
    </div>
  );
}
