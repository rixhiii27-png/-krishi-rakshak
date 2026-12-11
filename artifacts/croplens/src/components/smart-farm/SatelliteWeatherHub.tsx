import { Link } from 'wouter';
import {
  ArrowUpRight,
  CloudRain,
  CloudSun,
  Droplets,
  MapPin,
  RefreshCw,
  Satellite,
  Wind,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { useLocationService } from '@/components/location-context';
import type {
  SavedFarmField,
  SavedSatelliteObservation,
} from '@/lib/satellite-firestore';
import type { WeatherForecast } from '@/lib/weather-service';

interface SatelliteWeatherHubProps {
  savedFields: SavedFarmField[];
  satelliteObservations: SavedSatelliteObservation[];
  weather: WeatherForecast | null;
  weatherLoading: boolean;
  onRefreshWeather: () => Promise<void>;
}

function getDailyFarmDecisions(day: WeatherForecast['days'][number]) {
  const rain = Number(day.rainfall) || 0;
  const prob = Number(day.rainProbability) || 0;
  const maxT = Number(day.maxTemperature) || 30;
  const wind = Number(day.windSpeed) || 0;

  const sowing =
    rain >= 25
      ? 'Delay (Waterlogging risk)'
      : maxT >= 41
        ? 'Caution (Heat stress)'
        : 'Suitable window';

  const irrigation =
    rain >= 10 || prob >= 70
      ? 'Pause / Delay (Rain expected)'
      : maxT >= 36
        ? 'Irrigate early morning/evening'
        : 'Standard schedule';

  const spraying =
    rain >= 3 || prob >= 55
      ? 'Avoid (Wash-off risk)'
      : wind >= 18
        ? 'Avoid (Wind drift)'
        : maxT >= 37
          ? 'Early morning only'
          : 'Suitable calm window';

  const harvesting =
    rain >= 5 || prob >= 60
      ? 'Protect / Pause harvest'
      : 'Dry harvest window';

  return { sowing, irrigation, spraying, harvesting };
}

export function SatelliteWeatherHub({
  savedFields,
  satelliteObservations,
  weather,
  weatherLoading,
  onRefreshWeather,
}: SatelliteWeatherHubProps) {
  const { t, formatDate, formatNumber } = useI18n();
  const { location } = useLocationService();

  return (
    <div className="space-y-6">
      {/* Module 8: Integrated Satellite-Based Farm Intelligence */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {t('sf.satWeather.satEyebrow' as never) || 'Module 8 · Satellite-Based Farm Intelligence'}
            </div>
            <h2 className="mt-0.5 text-xl font-bold text-stone-900">
              Saved Satellite Fields &amp; Sentinel-2 Indices
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Live mirror of your boundaries and Sentinel-2 NDVI / NDWI / NDMI records from the Satellite Monitoring module (zero duplicate data).
            </p>
          </div>
          <Link
            href="/satellite"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Satellite className="h-3.5 w-3.5" /> Open Full Satellite Map <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {savedFields.length === 0 ? (
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-5 text-sm text-stone-600">
            No farm boundary polygons saved yet. Open{' '}
            <Link href="/satellite" className="font-semibold text-emerald-700 underline">
              Satellite Monitoring
            </Link>{' '}
            to draw your field boundary and fetch Copernicus Sentinel-2 NDVI, NDWI, and NDMI vegetation passes.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {savedFields.map((fld) => (
              <div key={fld.id} className="rounded-xl border border-stone-200 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-stone-900 truncate">{fld.name}</div>
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-stone-500 truncate">
                      <MapPin className="h-3 w-3 shrink-0" />
                      {fld.location || `${fld.district}, ${fld.state}`}
                    </div>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-emerald-700 shrink-0">
                    {formatNumber(fld.areaAcres, { maximumFractionDigits: 2 })} ac
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-600 tabular-nums">
                  <span>Crop: {fld.cropType}</span>
                  <span>·</span>
                  <span>
                    {fld.mode === 'polygon' ? `${fld.polygon.length}-pt polygon` : `${fld.radiusMeters}m radius`}
                  </span>
                  {typeof fld.lastMeanNdvi === 'number' && (
                    <>
                      <span>·</span>
                      <span className="font-semibold text-emerald-800">
                        NDVI {fld.lastMeanNdvi.toFixed(2)}
                      </span>
                    </>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-stone-400 tabular-nums">
                  {fld.latitude.toFixed(4)}°N, {fld.longitude.toFixed(4)}°E
                  {fld.lastObservationDate ? ` · Pass: ${fld.lastObservationDate}` : ''}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Recent Satellite Observations Table */}
        {satelliteObservations.length > 0 && (
          <div className="mt-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600 mb-2">
              Recent Recorded Sentinel-2 Observations
            </h3>
            <div className="overflow-x-auto rounded-xl border border-stone-200">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-stone-50 text-xs font-semibold text-stone-600">
                  <tr>
                    <th className="px-3.5 py-2.5">Date</th>
                    <th className="px-3.5 py-2.5">Field</th>
                    <th className="px-3.5 py-2.5">NDVI</th>
                    <th className="px-3.5 py-2.5">NDWI</th>
                    <th className="px-3.5 py-2.5">NDMI</th>
                    <th className="px-3.5 py-2.5">Stress %</th>
                    <th className="px-3.5 py-2.5">Condition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {satelliteObservations.slice(0, 6).map((obs) => (
                    <tr key={obs.id}>
                      <td className="px-3.5 py-2.5 tabular-nums whitespace-nowrap font-medium text-stone-900">
                        {obs.observationDate}
                      </td>
                      <td className="px-3.5 py-2.5 text-stone-700">{obs.farmName}</td>
                      <td className="px-3.5 py-2.5 tabular-nums font-semibold text-emerald-700">
                        {obs.meanNDVI.toFixed(2)}
                      </td>
                      <td className="px-3.5 py-2.5 tabular-nums text-stone-700">
                        {obs.meanNDWI.toFixed(2)}
                      </td>
                      <td className="px-3.5 py-2.5 tabular-nums text-stone-700">
                        {obs.meanNDMI.toFixed(2)}
                      </td>
                      <td className="px-3.5 py-2.5 tabular-nums text-stone-700">
                        {obs.stressAreaPercentage.toFixed(1)}%
                      </td>
                      <td className="px-3.5 py-2.5 text-stone-700">{obs.healthLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Module 9: Weather-Based Farm Decision Support */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {t('sf.satWeather.weatherEyebrow' as never) || 'Module 9 · Weather-Based Farm Decision Support'}
            </div>
            <h2 className="mt-0.5 text-xl font-bold text-stone-900">
              7-Day Agricultural Sowing, Spraying, Irrigation &amp; Harvest Matrix
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Powered by Open-Meteo Forecast for{' '}
              {location ? [location.placeName, location.district, location.state].filter(Boolean).join(', ') : 'your selected location'}.
              Clearly distinguishes forecasted weather guidance from physically observed field conditions.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onRefreshWeather()}
              disabled={weatherLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              href="/weather"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
            >
              <CloudSun className="h-3.5 w-3.5" /> Full Weather
            </Link>
          </div>
        </div>

        {!weather ? (
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-5 text-sm text-stone-600">
            Live weather forecast is not loaded yet. Set your location in My Farm or visit{' '}
            <Link href="/weather" className="font-semibold text-emerald-700 underline">
              Weather &amp; GPS
            </Link>
            .
          </div>
        ) : (
          <div className="space-y-4">
            {/* Current Observed / Model Conditions Strip */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-stone-200 p-3">
                <div className="text-xs text-stone-500">Temperature</div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-stone-900">
                  {Math.round(weather.current.temperature)}°C
                </div>
              </div>
              <div className="rounded-xl border border-stone-200 p-3">
                <div className="text-xs text-stone-500 flex items-center gap-1">
                  <Droplets className="h-3.5 w-3.5 text-sky-600" /> Humidity
                </div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-stone-900">
                  {Math.round(weather.current.humidity)}%
                </div>
              </div>
              <div className="rounded-xl border border-stone-200 p-3">
                <div className="text-xs text-stone-500 flex items-center gap-1">
                  <Wind className="h-3.5 w-3.5 text-stone-500" /> Wind Speed
                </div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-stone-900">
                  {Math.round(weather.current.windSpeed)} km/h
                </div>
              </div>
              <div className="rounded-xl border border-stone-200 p-3">
                <div className="text-xs text-stone-500 flex items-center gap-1">
                  <CloudRain className="h-3.5 w-3.5 text-sky-600" /> Next 3-Day Rain
                </div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-stone-900">
                  {weather.days
                    .slice(0, 3)
                    .reduce((acc, d) => acc + (Number(d.rainfall) || 0), 0)
                    .toFixed(1)}{' '}
                  mm
                </div>
              </div>
            </div>

            {/* 7-Day Decision Table */}
            <div className="overflow-x-auto rounded-xl border border-stone-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 font-semibold text-stone-600">
                  <tr>
                    <th className="px-3 py-2.5">Date (Forecast)</th>
                    <th className="px-3 py-2.5">Temp / Rain</th>
                    <th className="px-3 py-2.5">Sowing</th>
                    <th className="px-3 py-2.5">Irrigation</th>
                    <th className="px-3 py-2.5">Spraying</th>
                    <th className="px-3 py-2.5">Harvesting</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {weather.days.slice(0, 7).map((day) => {
                    const dec = getDailyFarmDecisions(day);
                    return (
                      <tr key={day.date}>
                        <td className="px-3 py-2.5 font-semibold text-stone-900 whitespace-nowrap tabular-nums">
                          {formatDate(day.date)}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-stone-700">
                          {Math.round(day.minTemperature)}–{Math.round(day.maxTemperature)}°C ·{' '}
                          {Number(day.rainfall || 0).toFixed(1)} mm ({day.rainProbability}%)
                        </td>
                        <td className="px-3 py-2.5 text-stone-700">{dec.sowing}</td>
                        <td className="px-3 py-2.5 text-stone-700">{dec.irrigation}</td>
                        <td className="px-3 py-2.5 text-stone-700">{dec.spraying}</td>
                        <td className="px-3 py-2.5 text-stone-700">{dec.harvesting}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
