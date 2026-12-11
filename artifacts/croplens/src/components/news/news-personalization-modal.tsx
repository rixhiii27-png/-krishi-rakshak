import { useState } from 'react';
import { Bell, Check, MapPin, SlidersHorizontal, X } from 'lucide-react';
import {
  FARMING_INTEREST_TOPICS,
  INDIAN_STATES_LIST,
  KARNATAKA_DISTRICTS_LIST,
  NEWS_CATEGORY_LIST,
  POPULAR_FARMING_CROPS,
  type NewsCategoryId,
  type NewsPersonalizationPrefs,
} from '@/lib/news-client';
import { useI18n } from '@/components/i18n-context';

interface NewsPersonalizationModalProps {
  open: boolean;
  initialPrefs: NewsPersonalizationPrefs;
  isSignedIn: boolean;
  onSave: (prefs: NewsPersonalizationPrefs) => Promise<void>;
  onClose: () => void;
}

export function NewsPersonalizationModal({
  open,
  initialPrefs,
  isSignedIn,
  onSave,
  onClose,
}: NewsPersonalizationModalProps) {
  const { t } = useI18n();
  const [state, setState] = useState(initialPrefs.state || 'Karnataka');
  const [district, setDistrict] = useState(initialPrefs.district || '');
  const [crops, setCrops] = useState<string[]>(initialPrefs.crops || []);
  const [interests, setInterests] = useState<string[]>(initialPrefs.interests || []);
  const [categories, setCategories] = useState<NewsCategoryId[]>(initialPrefs.categories || []);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    Boolean(initialPrefs.notificationsEnabled),
  );
  const [subscribedCategories, setSubscribedCategories] = useState<NewsCategoryId[]>(
    initialPrefs.subscribedCategories || [],
  );
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const toggleItem = <T extends string>(list: T[], item: T, max: number): T[] => {
    if (list.includes(item)) return list.filter((x) => x !== item);
    if (list.length >= max) return list;
    return [...list, item];
  };

  const handleSubmit = async () => {
    setSaving(true);
    try {
      await onSave({
        state,
        district: state === 'Karnataka' ? district : district.trim(),
        crops,
        interests,
        categories,
        notificationsEnabled,
        subscribedCategories: notificationsEnabled
          ? subscribedCategories.length > 0
            ? subscribedCategories
            : categories.length > 0
            ? categories
            : ['karnataka-agriculture', 'weather-climate', 'government-policy']
          : [],
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setState('Karnataka');
    setDistrict('');
    setCrops([]);
    setInterests([]);
    setCategories([]);
    setNotificationsEnabled(false);
    setSubscribedCategories([]);
  };

  const categoryChoices = NEWS_CATEGORY_LIST.filter((c) => c.id !== 'all') as Array<{
    id: NewsCategoryId;
    shortLabel: string;
    fullLabel: string;
  }>;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="news-prefs-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full sm:max-w-2xl max-h-[92vh] sm:rounded-xl rounded-t-2xl border border-stone-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-stone-200 bg-[#F7FAF8]">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-[#176B4D]" />
            <div>
              <h2 id="news-prefs-title" className="text-base font-semibold text-stone-900">
                {t('news.personalizeTitle')}
              </h2>
              <p className="text-xs text-stone-500">
                {t('news.personalizeDesc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-stone-500 hover:bg-stone-200/60"
            aria-label="Close personalization"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-5 py-5 space-y-6 flex-1">
          {/* 1. Manual Location Selection */}
          <section className="space-y-3">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-stone-900">
              <MapPin className="w-4 h-4 text-[#176B4D]" />
              <span>Your Farming Region</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">State</label>
                <select
                  value={state}
                  onChange={(e) => {
                    setState(e.target.value);
                    if (e.target.value !== 'Karnataka') setDistrict('');
                  }}
                  className="w-full h-10 px-3 text-sm rounded-lg border border-stone-300 bg-white text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#176B4D]/30 focus:border-[#176B4D]"
                >
                  {INDIAN_STATES_LIST.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  District (Optional)
                </label>
                {state === 'Karnataka' ? (
                  <select
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full h-10 px-3 text-sm rounded-lg border border-stone-300 bg-white text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#176B4D]/30 focus:border-[#176B4D]"
                  >
                    <option value="">All Karnataka Districts</option>
                    {KARNATAKA_DISTRICTS_LIST.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="e.g. Nashik, Pune, Guntur"
                    className="w-full h-10 px-3 text-sm rounded-lg border border-stone-300 bg-white text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#176B4D]/30 focus:border-[#176B4D]"
                  />
                )}
              </div>
            </div>
          </section>

          {/* 2. Preferred Crops */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-stone-900">Preferred Crops</span>
              <span className="text-xs text-stone-500">{crops.length}/10 selected</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {POPULAR_FARMING_CROPS.map((crop) => {
                const active = crops.includes(crop);
                return (
                  <button
                    key={crop}
                    type="button"
                    onClick={() => setCrops(toggleItem(crops, crop, 10))}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#176B4D] text-white border-[#176B4D]'
                        : 'bg-white text-stone-700 border-stone-300 hover:border-[#176B4D]/60'
                    }`}
                  >
                    {active && <Check className="w-3 h-3 inline mr-1" />}
                    {crop}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Preferred News Categories */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-stone-900">Priority News Categories</span>
              <span className="text-xs text-stone-500">{categories.length} selected</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {categoryChoices.map((cat) => {
                const active = categories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategories(toggleItem(categories, cat.id, 10))}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-[#E9F5EE] text-[#14532D] border-[#176B4D]'
                        : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                    }`}
                  >
                    {cat.fullLabel}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Farming Interests */}
          <section className="space-y-2.5">
            <span className="block text-sm font-semibold text-stone-900">Farming Topics</span>
            <div className="flex flex-wrap gap-2">
              {FARMING_INTEREST_TOPICS.map((topic) => {
                const active = interests.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => setInterests(toggleItem(interests, topic, 8))}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-white text-stone-700 border-stone-300 hover:border-stone-500'
                    }`}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 5. Opt-in News Alerts */}
          <section className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-2.5">
                <Bell className="w-4 h-4 text-[#176B4D] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-stone-900">
                    Opt-in Breaking & Category Alerts
                  </h3>
                  <p className="text-xs text-stone-600 mt-0.5">
                    Receive high-priority updates for MSP announcements, severe IMD weather alerts, and your subscribed categories. Duplicate alerts for the same story are automatically prevented.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notificationsEnabled}
                onClick={() => setNotificationsEnabled(!notificationsEnabled)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  notificationsEnabled ? 'bg-[#176B4D]' : 'bg-stone-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                    notificationsEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {notificationsEnabled && (
              <div className="pt-2 border-t border-stone-200 space-y-2">
                <p className="text-xs font-medium text-stone-700">
                  Subscribe to alert categories:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {categoryChoices.map((cat) => {
                    const sub = subscribedCategories.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setSubscribedCategories(toggleItem(subscribedCategories, cat.id, 10))
                        }
                        className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                          sub
                            ? 'bg-[#176B4D] text-white border-[#176B4D]'
                            : 'bg-white text-stone-700 border-stone-300 hover:border-[#176B4D]'
                        }`}
                      >
                        {cat.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {!isSignedIn && (
              <p className="text-[11px] text-stone-500">
                Sign in with Google to sync preferences, bookmarks, and alert history across your devices.
              </p>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-stone-200 bg-stone-50 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium text-stone-600 hover:text-stone-900"
          >
            {t('common.reset')}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-200/70 rounded-lg"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmit()}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#176B4D] text-white hover:bg-[#12553D] disabled:opacity-60 transition-colors"
            >
              {saving ? t('common.saving') : t('news.savePreferences')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
