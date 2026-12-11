import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  Mic,
  MicOff,
  Sprout,
  Database,
  Sparkles,
  ChevronRight,
  Info,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  Droplets,
  Thermometer,
  Calendar,
  Volume2,
  X,
  Clock,
  Activity,
  Bug,
  RefreshCw,
  Languages,
} from 'lucide-react';
import {
  searchCropsKnowledge,
  fetchCropDetails,
  fetchCropCategories,
  fetchCropEngineStats,
  subscribeToDatabaseUpdates,
  getCurrentCatalogCount,
  SearchMatchSummary,
  CropDetailedRecord,
  CropCategorySummary,
  CropKnowledgeEngineStats,
  getOfflineCachedCrops,
  getFavoriteCropIds,
  toggleFavoriteCropId,
} from '@/lib/crop-knowledge-client';
import { useI18n } from '@/components/i18n-context';
import { LANGUAGE_OPTIONS, type AppLanguage } from '@/lib/locales/types';
import { speakText, SPEECH_RECOGNITION_LANG_MAP, getBcp47ForLanguage } from '@/lib/voice';
import {
  getLocalizedCropCategory,
  getLocalizedCropName,
  getLocalizedCropStatus,
  getLocalizedTaxonomicRank,
  isPlaceholderLocalName,
  LANG_FULL_NAME_MAP,
  sanitizeNativeLocalName,
} from '@/lib/dynamic-translator';
import { translateDynamicBatch } from '@/lib/use-dynamic-translation';

interface CropKnowledgeEngineProps {
  onSelectCropForDiagnosis?: (cropName: string) => void;
  onSelectCropForTracker?: (cropName: string) => void;
}

interface TranslatedCropProfile {
  commonName?: string;
  description?: string;
  growthHabit?: string;
  season?: string;
  climate?: string;
  soil?: string;
  sowingInformation?: string;
  harvestingInformation?: string;
  nutrientRequirements?: string;
  irrigationConsiderations?: string;
  waterRequirements?: string;
  uses?: string[];
  farmerTips?: string[];
  diseases?: Array<{
    name: string;
    category: string;
    symptoms: string[];
    treatmentGuidance: string[];
  }>;
}

const FULL_NAME_TO_CODE: Record<string, AppLanguage> = Object.entries(LANG_FULL_NAME_MAP).reduce(
  (acc, [code, full]) => {
    acc[full.toLowerCase()] = code as AppLanguage;
    return acc;
  },
  {} as Record<string, AppLanguage>,
);

const LANG_LABEL_BY_CODE: Record<string, string> = LANGUAGE_OPTIONS.reduce(
  (acc, opt) => {
    acc[opt.code.toLowerCase()] = `${opt.native} (${opt.english})`;
    return acc;
  },
  {} as Record<string, string>,
);

function resolveStaticNativeName(
  crop: { commonName: string; localNameInRequestedLanguage?: string; localNames?: Record<string, string> },
  lang: AppLanguage,
): string | undefined {
  if (lang === 'en') return crop.commonName;
  if (crop.localNameInRequestedLanguage) {
    const cleaned = sanitizeNativeLocalName(crop.localNameInRequestedLanguage, lang, crop.commonName);
    if (cleaned) return cleaned;
  }
  if (crop.localNames) {
    const fullKey = LANG_FULL_NAME_MAP[lang];
    const raw = crop.localNames[lang] || (fullKey ? crop.localNames[fullKey] : undefined);
    const cleaned = sanitizeNativeLocalName(raw, lang, crop.commonName);
    if (cleaned) return cleaned;
  }
  const dictName = getLocalizedCropName(crop.commonName, lang);
  if (dictName && dictName.toLowerCase() !== crop.commonName.toLowerCase()) {
    return dictName;
  }
  return undefined;
}

export const CropKnowledgeEngine: React.FC<CropKnowledgeEngineProps> = ({
  onSelectCropForDiagnosis,
}) => {
  const { language, t, formatNumber } = useI18n();

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [onlyAgroCrops, setOnlyAgroCrops] = useState(false);
  const [results, setResults] = useState<SearchMatchSummary[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [actualTotalRecords, setActualTotalRecords] = useState<number>(() => getCurrentCatalogCount());
  const [executionTime, setExecutionTime] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [categories, setCategories] = useState<CropCategorySummary[]>([]);

  // Live dynamic translation cache for visible crop card names not found in static dictionary
  const [dynamicCardNames, setDynamicCardNames] = useState<Record<string, string>>({});

  // Voice Search State
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  // Detailed Modal State
  const [selectedCropId, setSelectedCropId] = useState<string | null>(null);
  const [detailedCrop, setDetailedCrop] = useState<CropDetailedRecord | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailTab, setDetailTab] = useState<'overview' | 'cultivation' | 'management' | 'pests' | 'languages' | 'sources'>('overview');
  const [translatedProfile, setTranslatedProfile] = useState<TranslatedCropProfile | null>(null);
  const [isTranslatingProfile, setIsTranslatingProfile] = useState(false);
  const [showOriginalProfile, setShowOriginalProfile] = useState(false);

  // Stats & Health Report Modal
  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false);
  const [stats, setStats] = useState<CropKnowledgeEngineStats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(false);

  // Offline Cached & Favorites
  const [recentCrops, setRecentCrops] = useState<CropDetailedRecord[]>([]);
  const [, setFavoriteIds] = useState<string[]>([]);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  // Debounce ref
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Search execution (100% Offline Local Engine)
  const performSearch = async (queryText: string, cat: string, onlyAgro: boolean, langOverride?: AppLanguage) => {
    const activeLang = langOverride || language;
    setIsLoading(true);
    try {
      const res = await searchCropsKnowledge({
        q: queryText,
        category: cat === 'all' ? undefined : cat,
        language: activeLang,
        limit: 24,
        onlyWithAgronomicData: onlyAgro,
      });

      const rawList = res.results || [];
      const seen = new Set<string>();
      const deduplicated = rawList.filter((item) => {
        if (!item?.id || seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });

      setResults(deduplicated);
      setTotalCount(res.total || 0);
      setActualTotalRecords(res.actualTotalRecords || 289);
      setExecutionTime(res.executionTimeMs || 1);
    } catch (err: any) {
      console.warn('[Crop Engine] Search error:', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  // Load categories & initial popular crops on mount, and subscribe to catalog upgrade
  useEffect(() => {
    fetchCropCategories().then((cats) => {
      if (cats && cats.length > 0) setCategories(cats);
    });
    setRecentCrops(getOfflineCachedCrops().slice(0, 6));
    setFavoriteIds(getFavoriteCropIds());
    performSearch('', 'all', false, language);

    const unsubscribe = subscribeToDatabaseUpdates((newStats) => {
      setActualTotalRecords(newStats.totalRecords);
      fetchCropCategories().then((cats) => {
        if (cats && cats.length > 0) setCategories(cats);
      });
      performSearch(searchTerm, selectedCategory, onlyAgroCrops);
    });

    return () => unsubscribe();
  }, []);

  // Immediately re-run search & refresh native names whenever global language changes
  useEffect(() => {
    setDynamicCardNames({});
    performSearch(searchTerm, selectedCategory, onlyAgroCrops, language);
  }, [language]);

  // Batch-translate visible crop card common names that lack static localizations
  useEffect(() => {
    if (language === 'en') {
      setDynamicCardNames({});
      return;
    }

    const candidates: Array<{ id: string; text: string }> = [];
    const seenIds = new Set<string>();

    for (const crop of results) {
      if (seenIds.has(crop.id)) continue;
      const staticName = resolveStaticNativeName(crop, language);
      if (!staticName && crop.commonName) {
        seenIds.add(crop.id);
        candidates.push({ id: crop.id, text: crop.commonName });
      }
    }
    for (const crop of recentCrops) {
      if (seenIds.has(crop.id)) continue;
      const staticName = resolveStaticNativeName(crop, language);
      if (!staticName && crop.commonName) {
        seenIds.add(crop.id);
        candidates.push({ id: crop.id, text: crop.commonName });
      }
    }

    if (candidates.length === 0) return;

    let cancelled = false;
    translateDynamicBatch(
      candidates.map((c) => c.text),
      language,
      'agricultural crop and botanical common name (translate into natural regional script; do NOT translate scientific Latin binomial names)',
    ).then((translatedList) => {
      if (cancelled) return;
      const nextMap: Record<string, string> = {};
      candidates.forEach((c, idx) => {
        const tr = translatedList[idx]?.trim();
        if (tr && tr.toLowerCase() !== c.text.toLowerCase()) {
          nextMap[c.id] = tr;
        }
      });
      setDynamicCardNames((prev) => ({ ...prev, ...nextMap }));
    });

    return () => {
      cancelled = true;
    };
  }, [results, recentCrops, language]);

  // Batch-translate opened CropDetailedRecord fields into the active language (cached, preserving Latin names & units)
  useEffect(() => {
    setShowOriginalProfile(false);
    if (!detailedCrop || language === 'en') {
      setTranslatedProfile(null);
      setIsTranslatingProfile(false);
      return;
    }

    let cancelled = false;
    const stringsToTranslate: string[] = [];
    const slots: Array<{ key: string; subIndex?: number; field?: string }> = [];

    const pushSlot = (val: string | undefined, key: string, subIndex?: number, field?: string) => {
      const trimmed = (val || '').trim();
      if (!trimmed) return;
      slots.push({ key, subIndex, field });
      stringsToTranslate.push(trimmed);
    };

    const staticName = resolveStaticNativeName(detailedCrop, language);
    if (!staticName) {
      pushSlot(detailedCrop.commonName, 'commonName');
    }

    pushSlot(detailedCrop.description, 'description');
    pushSlot(detailedCrop.growthHabit, 'growthHabit');
    pushSlot(detailedCrop.season, 'season');
    pushSlot(detailedCrop.climate, 'climate');
    pushSlot(detailedCrop.soilRequirements || detailedCrop.soil, 'soil');
    pushSlot(detailedCrop.sowingInformation, 'sowingInformation');
    pushSlot(detailedCrop.harvestingInformation, 'harvestingInformation');
    pushSlot(detailedCrop.nutrientRequirements, 'nutrientRequirements');
    pushSlot(detailedCrop.irrigationConsiderations, 'irrigationConsiderations');
    pushSlot(detailedCrop.waterRequirements, 'waterRequirements');

    (detailedCrop.uses || []).forEach((u, i) => pushSlot(u, 'uses', i));
    (detailedCrop.farmerTips || []).forEach((tip, i) => pushSlot(tip, 'farmerTips', i));

    const diseasesList = detailedCrop.commonDiseases || detailedCrop.diseases || [];
    diseasesList.forEach((d, i) => {
      pushSlot(d.name, 'disease', i, 'name');
      pushSlot(d.category, 'disease', i, 'category');
      if (d.symptoms?.length) pushSlot(d.symptoms.join('; '), 'disease', i, 'symptoms');
      if (d.treatmentGuidance?.length) pushSlot(d.treatmentGuidance.join('; '), 'disease', i, 'treatmentGuidance');
    });

    if (stringsToTranslate.length === 0) {
      setTranslatedProfile(staticName ? { commonName: staticName } : null);
      return;
    }

    setIsTranslatingProfile(true);
    translateDynamicBatch(
      stringsToTranslate,
      language,
      'agronomic crop guide and plant pathology profile (preserve all Latin scientific names, family/genus names, pH numbers, °C temperatures, mm rainfall, and kg/ha units unchanged)',
    )
      .then((translated) => {
        if (cancelled) return;
        const profile: TranslatedCropProfile = {
          commonName: staticName,
          uses: detailedCrop.uses ? [...detailedCrop.uses] : undefined,
          farmerTips: detailedCrop.farmerTips ? [...detailedCrop.farmerTips] : undefined,
          diseases: diseasesList.map((d) => ({
            name: d.name,
            category: d.category,
            symptoms: [...d.symptoms],
            treatmentGuidance: [...d.treatmentGuidance],
          })),
        };

        slots.forEach((slot, idx) => {
          const val = translated[idx] || stringsToTranslate[idx];
          if (slot.key === 'uses' && typeof slot.subIndex === 'number' && profile.uses) {
            profile.uses[slot.subIndex] = val;
          } else if (slot.key === 'farmerTips' && typeof slot.subIndex === 'number' && profile.farmerTips) {
            profile.farmerTips[slot.subIndex] = val;
          } else if (slot.key === 'disease' && typeof slot.subIndex === 'number' && profile.diseases?.[slot.subIndex]) {
            const target = profile.diseases[slot.subIndex];
            if (slot.field === 'name') target.name = val;
            else if (slot.field === 'category') target.category = val;
            else if (slot.field === 'symptoms') target.symptoms = [val];
            else if (slot.field === 'treatmentGuidance') target.treatmentGuidance = [val];
          } else {
            (profile as any)[slot.key] = val;
          }
        });

        setTranslatedProfile(profile);
      })
      .finally(() => {
        if (!cancelled) setIsTranslatingProfile(false);
      });

    return () => {
      cancelled = true;
    };
  }, [detailedCrop, language]);

  // Helper to get the display title for any crop card
  const getDisplayCropTitle = (crop: {
    id: string;
    commonName: string;
    localNameInRequestedLanguage?: string;
    localNames?: Record<string, string>;
  }): { primary: string; secondaryEnglish?: string } => {
    if (language === 'en') {
      return { primary: crop.commonName };
    }
    const staticNative = resolveStaticNativeName(crop, language);
    if (staticNative) {
      return { primary: staticNative, secondaryEnglish: crop.commonName };
    }
    const dynNative = dynamicCardNames[crop.id];
    if (dynNative) {
      return { primary: dynNative, secondaryEnglish: crop.commonName };
    }
    return { primary: crop.commonName };
  };

  // Debounced input handler (200ms)
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchTerm(val);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      performSearch(val, selectedCategory, onlyAgroCrops);
    }, 200);
  };

  const handleCategorySelect = (catName: string) => {
    setSelectedCategory(catName);
    performSearch(searchTerm, catName, onlyAgroCrops);
  };

  const handleToggleAgroFilter = () => {
    const nextVal = !onlyAgroCrops;
    setOnlyAgroCrops(nextVal);
    performSearch(searchTerm, selectedCategory, nextVal);
  };

  // Voice Search Handler (supports all 23 configured languages)
  const handleToggleVoiceSearch = () => {
    if (isListening) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setIsListening(false);
      return;
    }

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNotice(t('knowledge.voiceUnsupported'));
      setTimeout(() => setVoiceNotice(null), 4000);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = SPEECH_RECOGNITION_LANG_MAP[language] || getBcp47ForLanguage(language);

      rec.onstart = () => {
        setIsListening(true);
      };

      rec.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          setSearchTerm(transcript);
          performSearch(transcript, selectedCategory, onlyAgroCrops);
        }
        setIsListening(false);
      };

      rec.onerror = () => {
        setIsListening(false);
      };

      rec.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  // Open detailed crop modal
  const handleOpenCrop = async (id: string) => {
    setSelectedCropId(id);
    setDetailTab('overview');
    setIsLoadingDetails(true);
    setTranslatedProfile(null);
    setShowOriginalProfile(false);
    try {
      const details = await fetchCropDetails(id);
      setDetailedCrop(details);
      setRecentCrops(getOfflineCachedCrops().slice(0, 6));
    } catch (err: any) {
      console.warn('[Crop Engine] Details error:', err.message);
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const handleOpenStats = async () => {
    setIsStatsModalOpen(true);
    setIsLoadingStats(true);
    try {
      const st = await fetchCropEngineStats();
      setStats(st);
    } catch (err: any) {
      console.warn('[Crop Engine] Stats error:', err.message);
    } finally {
      setIsLoadingStats(false);
    }
  };

  // Voice narration helper
  const handleSpeakDetails = (text: string) => {
    speakText(text, language);
  };

  // Cleaned regional names list for Tab 5 (filters out auto-generated placeholders)
  const cleanedRegionalNames = useMemo(() => {
    if (!detailedCrop?.localNames) return [];
    const seen = new Set<string>();
    const entries: Array<{ code: string; label: string; value: string }> = [];

    for (const [rawCode, rawVal] of Object.entries(detailedCrop.localNames)) {
      if (!rawVal || isPlaceholderLocalName(rawVal, detailedCrop.commonName)) continue;
      const lower = rawCode.toLowerCase();
      const isoCode = FULL_NAME_TO_CODE[lower] || (lower as AppLanguage);
      if (seen.has(isoCode)) continue;
      const sanitized = isoCode === 'en' ? rawVal.trim() : sanitizeNativeLocalName(rawVal, isoCode, detailedCrop.commonName);
      if (!sanitized) continue;
      seen.add(isoCode);
      entries.push({
        code: isoCode,
        label: LANG_LABEL_BY_CODE[isoCode] || rawCode.toUpperCase(),
        value: sanitized,
      });
    }
    return entries;
  }, [detailedCrop]);

  // Active display profile for the opened crop modal (respects Original/Translated toggle)
  const useTranslated = language !== 'en' && !showOriginalProfile && translatedProfile !== null;
  const activeModalTitle = detailedCrop
    ? useTranslated && translatedProfile?.commonName
      ? translatedProfile.commonName
      : language !== 'en' && !showOriginalProfile
        ? getDisplayCropTitle(detailedCrop).primary
        : detailedCrop.commonName
    : t('knowledge.loadingCrop');

  const activeDescription = detailedCrop
    ? useTranslated && translatedProfile?.description
      ? translatedProfile.description
      : detailedCrop.description
    : '';

  const activeGrowthHabit = detailedCrop
    ? useTranslated && translatedProfile?.growthHabit
      ? translatedProfile.growthHabit
      : detailedCrop.growthHabit
        ? getLocalizedTaxonomicRank(detailedCrop.growthHabit, language)
        : t('knowledge.herbaceous')
    : t('knowledge.herbaceous');

  const activeSoil = detailedCrop
    ? useTranslated && translatedProfile?.soil
      ? translatedProfile.soil
      : detailedCrop.soilRequirements || detailedCrop.soil
    : '';

  const activeSowing = detailedCrop
    ? useTranslated && translatedProfile?.sowingInformation
      ? translatedProfile.sowingInformation
      : detailedCrop.sowingInformation
    : '';

  const activeHarvesting = detailedCrop
    ? useTranslated && translatedProfile?.harvestingInformation
      ? translatedProfile.harvestingInformation
      : detailedCrop.harvestingInformation
    : '';

  const activeNutrients = detailedCrop
    ? useTranslated && translatedProfile?.nutrientRequirements
      ? translatedProfile.nutrientRequirements
      : detailedCrop.nutrientRequirements
    : '';

  const activeIrrigation = detailedCrop
    ? useTranslated && translatedProfile?.irrigationConsiderations
      ? translatedProfile.irrigationConsiderations
      : detailedCrop.irrigationConsiderations
    : '';

  const activeUses = detailedCrop
    ? useTranslated && translatedProfile?.uses
      ? translatedProfile.uses
      : detailedCrop.uses || []
    : [];

  const activeTips = detailedCrop
    ? useTranslated && translatedProfile?.farmerTips
      ? translatedProfile.farmerTips
      : detailedCrop.farmerTips || []
    : [];

  const rawDiseases = detailedCrop ? detailedCrop.commonDiseases || detailedCrop.diseases || [] : [];
  const activeDiseases = rawDiseases.map((d, idx) => {
    const tr = useTranslated ? translatedProfile?.diseases?.[idx] : undefined;
    return {
      ...d,
      name: tr?.name || d.name,
      category: tr?.category || d.category,
      symptoms: tr?.symptoms || d.symptoms,
      treatmentGuidance: tr?.treatmentGuidance || d.treatmentGuidance,
    };
  });

  // Unused toggleFavoriteCropId kept exported/imported cleanly for future favorite UI
  void toggleFavoriteCropId;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Banner & Knowledge Engine Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-900 via-teal-900 to-slate-900 text-white p-6 sm:p-8 shadow-xl border border-emerald-500/20">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-black tracking-wide uppercase">
              <Database className="w-3.5 h-3.5" />
              <span>{t('knowledge.badge')}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
              {t('knowledge.title')}
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/80 leading-relaxed">
              {t('knowledge.subtitle')}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handleOpenStats}
              className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-bold flex items-center gap-2 backdrop-blur-md transition-all active:scale-95"
            >
              <Activity className="w-4 h-4 text-emerald-400" />
              <span>{t('knowledge.healthReport')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Search & Query Center */}
      <div className="p-4 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        {/* Search Input Bar */}
        <div className="relative flex items-center">
          <Search className="absolute left-4 w-5 h-5 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={handleInputChange}
            placeholder={t('knowledge.searchPlaceholder')}
            className="w-full pl-12 pr-24 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
          />
          <div className="absolute right-3 flex items-center gap-1">
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  performSearch('', selectedCategory, onlyAgroCrops);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                title={t('knowledge.clearSearch')}
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleVoiceSearch}
              className={`p-2 rounded-xl transition-all ${
                isListening
                  ? 'bg-rose-500 text-white animate-pulse'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-emerald-500 hover:text-white'
              }`}
              title={isListening ? t('knowledge.voiceListening') : t('knowledge.voiceSearchTitle')}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {voiceNotice && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-semibold">
            <Info className="w-4 h-4 shrink-0" />
            <span>{voiceNotice}</span>
          </div>
        )}

        {/* Categories Bar & Quick Toggles */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          {/* Category Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full scrollbar-none text-xs">
            <button
              type="button"
              onClick={() => handleCategorySelect('all')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {t('knowledge.allRecords')}
            </button>

            {categories.map((cat) => (
              <button
                key={cat.category}
                type="button"
                onClick={() => handleCategorySelect(cat.category)}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 flex items-center gap-1.5 ${
                  selectedCategory === cat.category
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                <span>{getLocalizedCropCategory(cat.category, language)}</span>
                <span className="text-[10px] opacity-75">({formatNumber(cat.count)})</span>
              </button>
            ))}
          </div>

          {/* Toggle: Agronomic crops only */}
          <button
            type="button"
            onClick={handleToggleAgroFilter}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all border ${
              onlyAgroCrops
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t('knowledge.onlyVerifiedFieldCrops')}</span>
          </button>
        </div>

        {/* Search Stats Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
          <span>
            {onlyAgroCrops
              ? t('knowledge.showingFieldCrops', { shown: formatNumber(results.length), total: formatNumber(totalCount) })
              : t('knowledge.showingResults', { shown: formatNumber(results.length), total: formatNumber(totalCount) })}
            {searchTerm && ` ${t('knowledge.searchFor')} "${searchTerm}"`}
          </span>
          <span className="text-[11px] font-mono flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>
              {t('knowledge.queryTime')}: <strong>{executionTime} ms</strong> &bull; {t('knowledge.localDatabase')}:{' '}
              <strong>
                {formatNumber(actualTotalRecords)} {t('knowledge.verifiedRecords')}
              </strong>
            </span>
          </span>
        </div>
      </div>

      {/* Recently Viewed Crops (if no query) */}
      {!searchTerm && recentCrops.length > 0 && selectedCategory === 'all' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Clock className="w-4 h-4 text-emerald-600" />
            <span>{t('knowledge.recentlyViewed')}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {recentCrops.map((c) => {
              const title = getDisplayCropTitle(c);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleOpenCrop(c.id)}
                  className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-left hover:border-emerald-500/50 hover:shadow-md transition-all group"
                >
                  <span className="text-xs font-black text-slate-900 dark:text-white block group-hover:text-emerald-600 truncate">
                    {title.primary}
                  </span>
                  <span className="text-[11px] text-slate-500 italic block truncate">{c.scientificName}</span>
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block mt-1 truncate">
                    {getLocalizedCropCategory(c.category, language)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Results Grid */}
      {isLoading ? (
        <div className="p-8 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <RefreshCw className="w-6 h-6 text-emerald-600 animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{t('knowledge.searchingDb')}</p>
        </div>
      ) : results.length === 0 ? (
        <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <Sprout className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="text-base font-black text-slate-900 dark:text-white">{t('knowledge.noCropFound')}</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {t('knowledge.noCropHint')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {results.map((crop) => {
            const title = getDisplayCropTitle(crop);
            return (
              <div
                key={crop.id}
                onClick={() => handleOpenCrop(crop.id)}
                className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between space-y-4 group"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      {getLocalizedCropStatus(crop.cropStatus, crop.category, language)}
                    </span>

                    {crop.hasAgronomicData && (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{t('knowledge.agronomyGuide')}</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white group-hover:text-emerald-600 transition-colors">
                      {title.primary}
                    </h3>
                    <p className="text-xs text-slate-500 italic">
                      {crop.scientificName}
                    </p>
                    {crop.category && (
                      <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 mt-0.5">
                        {getLocalizedCropCategory(crop.category, language)}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 flex items-center justify-between gap-2">
                    <span className="truncate">
                      {t('knowledge.family')}: <strong>{crop.family}</strong>
                    </span>
                    <span className="truncate">
                      {t('knowledge.rank')}: <strong>{getLocalizedTaxonomicRank(crop.taxonomicStatus, language)}</strong>
                    </span>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  <span>{t('knowledge.viewCompleteProfile')}</span>
                  <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detailed Crop Modal */}
      {selectedCropId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6 my-auto text-slate-900 dark:text-white max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-4 gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    {detailedCrop
                      ? getLocalizedCropStatus(detailedCrop.cropStatus, detailedCrop.category, language)
                      : t('knowledge.botanicalRecord')}
                  </span>
                  <span className="text-xs text-slate-500">
                    ID: <code className="font-mono">{selectedCropId}</code>
                  </span>
                  {detailedCrop?.dataQuality === 'VERIFIED' && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" />
                      <span>{t('knowledge.icarFaoVerified')}</span>
                    </span>
                  )}
                  {isTranslatingProfile && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center gap-1">
                      <RefreshCw className="w-3 h-3 animate-spin" />
                      <span>{t('knowledge.translatingContent')}</span>
                    </span>
                  )}
                </div>

                <h2 className="text-2xl font-black">{activeModalTitle}</h2>
                <p className="text-sm text-slate-500 italic">{detailedCrop?.scientificName}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {detailedCrop && language !== 'en' && translatedProfile && (
                  <button
                    type="button"
                    onClick={() => setShowOriginalProfile((prev) => !prev)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1.5"
                  >
                    <Languages className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{showOriginalProfile ? t('knowledge.showTranslated') : t('knowledge.showOriginal')}</span>
                  </button>
                )}
                {detailedCrop && (
                  <button
                    type="button"
                    onClick={() => handleSpeakDetails(`${activeModalTitle}. ${activeDescription || detailedCrop.climate || ''}`)}
                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300"
                    title={t('knowledge.readAloudTitle')}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedCropId(null)}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {isLoadingDetails || !detailedCrop ? (
              <div className="py-16 text-center space-y-3">
                <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin mx-auto" />
                <p className="text-xs font-bold text-slate-500">{t('knowledge.loadingProfile')}</p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Modal Navigation Tabs */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setDetailTab('overview')}
                    className={`px-3 py-2 rounded-xl transition-all shrink-0 ${
                      detailTab === 'overview'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t('knowledge.tabOverview')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('cultivation')}
                    className={`px-3 py-2 rounded-xl transition-all shrink-0 ${
                      detailTab === 'cultivation'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t('knowledge.tabCultivation')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('management')}
                    className={`px-3 py-2 rounded-xl transition-all shrink-0 ${
                      detailTab === 'management'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t('knowledge.tabManagement')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('pests')}
                    className={`px-3 py-2 rounded-xl transition-all shrink-0 ${
                      detailTab === 'pests'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t('knowledge.tabPests')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('languages')}
                    className={`px-3 py-2 rounded-xl transition-all shrink-0 ${
                      detailTab === 'languages'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t('knowledge.tabLanguages')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('sources')}
                    className={`px-3 py-2 rounded-xl transition-all shrink-0 ${
                      detailTab === 'sources'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t('knowledge.tabSources')}
                  </button>
                </div>

                {/* Tab 1: Overview & Taxonomy */}
                {detailTab === 'overview' && (
                  <div className="space-y-4 text-xs">
                    {activeDescription && (
                      <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-slate-800 dark:text-emerald-100 leading-relaxed">
                        {activeDescription}
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">{t('knowledge.family')}</span>
                        <strong className="text-sm">{detailedCrop.family}</strong>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">{t('knowledge.genus')}</span>
                        <strong className="text-sm">{detailedCrop.genus}</strong>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">{t('knowledge.taxonomicRank')}</span>
                        <strong className="text-sm">{getLocalizedTaxonomicRank(detailedCrop.taxonomicRank, language)}</strong>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">{t('knowledge.growthHabit')}</span>
                        <strong className="text-sm">{activeGrowthHabit}</strong>
                      </div>
                    </div>

                    {detailedCrop.synonyms && detailedCrop.synonyms.length > 0 && (
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                        <span className="font-bold text-slate-700 dark:text-slate-300">{t('knowledge.botanicalSynonyms')}:</span>
                        <p className="text-slate-500 italic">{detailedCrop.synonyms.join(', ')}</p>
                      </div>
                    )}

                    {activeUses.length > 0 && (
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                        <span className="font-bold text-slate-700 dark:text-slate-300">{t('knowledge.documentedUses')}:</span>
                        <div className="flex items-center gap-1.5 flex-wrap pt-1">
                          {activeUses.map((u, i) => (
                            <span key={i} className="px-2 py-0.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11px] font-medium">
                              {u}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 2: Cultivation & Agronomy */}
                {detailTab === 'cultivation' && (
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                        <span className="flex items-center gap-1 text-[10px] uppercase font-bold text-slate-400">
                          <Thermometer className="w-3.5 h-3.5 text-rose-500" />
                          <span>{t('knowledge.tempRange')}</span>
                        </span>
                        <strong className="text-sm block">{detailedCrop.temperatureRange || detailedCrop.temperature || '15°C - 35°C'}</strong>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                        <span className="flex items-center gap-1 text-[10px] uppercase font-bold text-slate-400">
                          <Droplets className="w-3.5 h-3.5 text-blue-500" />
                          <span>{t('knowledge.soilAndPh')}</span>
                        </span>
                        <strong className="text-sm block">pH {detailedCrop.preferredPh || '6.0 - 7.5'}</strong>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                        <span className="flex items-center gap-1 text-[10px] uppercase font-bold text-slate-400">
                          <Calendar className="w-3.5 h-3.5 text-emerald-500" />
                          <span>{t('knowledge.growthDuration')}</span>
                        </span>
                        <strong className="text-sm block">{detailedCrop.growthDuration || '90 - 150 days'}</strong>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                      <span className="font-bold text-slate-700 dark:text-slate-300">{t('knowledge.soilRequirements')}:</span>
                      <p className="text-slate-600 dark:text-slate-400">{activeSoil}</p>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                      <span className="font-bold text-slate-700 dark:text-slate-300">{t('knowledge.sowingSpacing')}:</span>
                      <p className="text-slate-600 dark:text-slate-400">{activeSowing}</p>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                      <span className="font-bold text-slate-700 dark:text-slate-300">{t('knowledge.harvestingStorage')}:</span>
                      <p className="text-slate-600 dark:text-slate-400">{activeHarvesting}</p>
                    </div>
                  </div>
                )}

                {/* Tab 3: Field Care & Nutrition */}
                {detailTab === 'management' && (
                  <div className="space-y-4 text-xs">
                    {activeNutrients && (
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                        <span className="font-bold text-slate-700 dark:text-slate-300">{t('knowledge.nutrientManagement')}:</span>
                        <p className="text-slate-600 dark:text-slate-400">{activeNutrients}</p>
                      </div>
                    )}

                    {activeIrrigation && (
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                        <span className="font-bold text-slate-700 dark:text-slate-300">{t('knowledge.irrigationSchedule')}:</span>
                        <p className="text-slate-600 dark:text-slate-400">{activeIrrigation}</p>
                      </div>
                    )}

                    {activeTips.length > 0 && (
                      <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-2">
                        <div className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                          <Sparkles className="w-4 h-4" />
                          <span>{t('knowledge.expertFarmerTips')}</span>
                        </div>
                        <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                          {activeTips.map((tip, idx) => (
                            <li key={idx}>{tip}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 4: Pests & Diseases */}
                {detailTab === 'pests' && (
                  <div className="space-y-4 text-xs">
                    {activeDiseases.length > 0 ? (
                      <div className="space-y-3">
                        <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                          {t('knowledge.documentedDiseases')} ({formatNumber(activeDiseases.length)})
                        </h4>
                        {activeDiseases.map((d, i) => (
                          <div key={i} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <strong className="text-sm text-slate-900 dark:text-white">{d.name}</strong>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-500/15 text-rose-600">
                                {d.category}
                              </span>
                            </div>
                            {d.scientificPathogen && (
                              <p className="text-slate-500 italic text-[11px]">
                                {t('knowledge.pathogen')}: {d.scientificPathogen}
                              </p>
                            )}
                            <div className="text-slate-600 dark:text-slate-300">
                              <strong>{t('knowledge.symptoms')}:</strong> {d.symptoms.join('; ')}
                            </div>
                            <div className="text-emerald-700 dark:text-emerald-300">
                              <strong>{t('knowledge.treatmentControl')}:</strong> {d.treatmentGuidance.join('; ')}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-500 text-center py-6">{t('knowledge.noDiseases')}</p>
                    )}

                    {onSelectCropForDiagnosis && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectCropForDiagnosis(activeModalTitle);
                          setSelectedCropId(null);
                        }}
                        className="w-full py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm"
                      >
                        <Bug className="w-4 h-4" />
                        <span>{t('knowledge.diagnoseInCropLens')}</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Tab 5: Regional Names (22 Languages) */}
                {detailTab === 'languages' && (
                  <div className="space-y-3 text-xs">
                    <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                      {t('knowledge.regionalAliases')}
                    </h4>
                    {cleanedRegionalNames.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                        {cleanedRegionalNames.map((entry) => (
                          <div key={entry.code} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-slate-400 truncate">{entry.label}</span>
                            <strong className="text-slate-800 dark:text-slate-200 text-right">{entry.value}</strong>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-500 py-4">{t('knowledge.noRegionalNames')}</p>
                    )}
                  </div>
                )}

                {/* Tab 6: Sources & Provenance */}
                {detailTab === 'sources' && (
                  <div className="space-y-3 text-xs">
                    <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-indigo-900 dark:text-indigo-300">
                        <ShieldCheck className="w-4 h-4" />
                        <span>{t('knowledge.dataProvenance')}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        {t('knowledge.provenanceBody')}
                      </p>
                    </div>

                    <div className="space-y-2">
                      {detailedCrop.sources && detailedCrop.sources.map((src, i) => (
                        <div key={i} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-slate-900 dark:text-white">{src.sourceName || src.title}</strong>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                              {src.license}
                            </span>
                          </div>
                          {src.citation && <p className="text-slate-500 text-[11px]">{src.citation}</p>}
                          <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                            <span>
                              {t('knowledge.version')}: {src.sourceVersion || t('knowledge.currentVersion')} &bull; {t('knowledge.verified')}:{' '}
                              {src.lastVerified || src.verificationDate}
                            </span>
                            {(src.sourceUrl || src.url) && (
                              <a
                                href={src.sourceUrl || src.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-emerald-600 hover:underline flex items-center gap-1"
                              >
                                <span>{t('knowledge.sourceLink')}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Health & Verification Report Modal */}
      {isStatsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5 text-slate-900 dark:text-white my-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600">
                  <Database className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-base font-black">{t('knowledge.healthTitle')}</h3>
                  <p className="text-xs text-slate-500">{t('knowledge.healthSubtitle')}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsStatsModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isLoadingStats || !stats ? (
              <div className="py-12 text-center space-y-2">
                <RefreshCw className="w-6 h-6 text-emerald-600 animate-spin mx-auto" />
                <p className="text-xs font-bold text-slate-500">{t('knowledge.calculatingStats')}</p>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">{t('knowledge.totalRecords')}</span>
                    <strong className="text-lg text-emerald-600 dark:text-emerald-400 block mt-0.5">
                      {formatNumber(stats.totalRecords)}
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">{t('knowledge.fieldCrops')}</span>
                    <strong className="text-lg text-blue-600 dark:text-blue-400 block mt-0.5">
                      {formatNumber(stats.totalAgriculturalCrops)}
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">{t('knowledge.botanicalTaxa')}</span>
                    <strong className="text-lg text-purple-600 dark:text-purple-400 block mt-0.5">
                      {formatNumber(stats.totalBotanicalSpecies)}
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">{t('knowledge.avgLatency')}</span>
                    <strong className="text-lg text-emerald-600 dark:text-emerald-400 block mt-0.5">
                      {stats.averageQueryTimeMs} ms
                    </strong>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-400">{t('knowledge.totalFamilies')}:</span>
                    <strong>
                      {formatNumber(stats.totalFamilies)} {t('knowledge.familiesUnit')}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-400">{t('knowledge.totalGenera')}:</span>
                    <strong>
                      {formatNumber(stats.totalGenera)} {t('knowledge.generaUnit')}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-400">{t('knowledge.multilingualAliasesLabel')}:</span>
                    <strong>
                      {formatNumber(stats.totalMultilingualAliases)} {t('knowledge.aliasesUnit')}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-400">{t('knowledge.synonymsMappedLabel')}:</span>
                    <strong>
                      {formatNumber(stats.totalSynonyms)} {t('knowledge.synonymsUnit')}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-400">{t('knowledge.fullAgroGuidesLabel')}:</span>
                    <strong>
                      {formatNumber(stats.recordsWithAgronomicData)} {t('knowledge.cropsUnit')}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-400">{t('knowledge.offlineEngineStatus')}:</span>
                    <strong className="text-emerald-600 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{t('knowledge.readyZeroNetwork')}</span>
                    </strong>
                  </div>
                </div>

                <div className="space-y-1 pt-1">
                  <span className="text-slate-400 text-[10px] uppercase font-bold block">{t('knowledge.authoritativeAttributions')}:</span>
                  {stats.sourcesAttributed.map((src, i) => (
                    <div key={i} className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>{src}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
