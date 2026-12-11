import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Bookmark,
  BookmarkCheck,
  Check,
  Clock,
  ExternalLink,
  Filter,
  Globe,
  Languages,
  Loader2,
  MapPin,
  Newspaper,
  Radio,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { useFirebaseAuth } from '@/components/firebase-auth-context';
import { languageOptions } from '@/lib/i18n';
import {
  fetchLiveNewsFeed,
  fetchNewsSourcesMeta,
  formatExactDateTime,
  formatNewsTimestamp,
  getLocalizedNewsCategory,
  INDIAN_STATES_LIST,
  KARNATAKA_DISTRICTS_LIST,
  NEWS_CATEGORY_LIST,
  translateArticlesBatch,
  triggerNewsRefresh,
  type NewsArticle,
  type NewsCategoryId,
  type NewsFeedResponse,
  type NewsFetchLog,
  type NewsPersonalizationPrefs,
} from '@/lib/news-client';
import {
  loadLocalNewsPrefs,
  newsFirestore,
  saveLocalNewsPrefs,
  type NewsNotificationDoc,
  type SavedArticleDoc,
} from '@/lib/news-firestore';
import { NewsArticleVisual } from './news-article-visual';
import { NewsAiModal } from './news-ai-modal';
import { NewsPersonalizationModal } from './news-personalization-modal';

const SEARCH_SUGGESTIONS = [
  'Karnataka APMC',
  'Tomato Kolar',
  'PM-KISAN',
  'MSP',
  'IMD Monsoon',
  'Arecanut',
  'Agri Drones',
  'ICAR Variety',
  'Organic Farming',
];

function policyStatusLabel(status: NewsArticle['policyStatus']): string | null {
  if (status === 'proposed') return 'Proposed policy';
  if (status === 'announced') return 'Official announcement';
  if (status === 'implemented') return 'Implemented scheme';
  return null;
}

export function NewsIntelligenceView() {
  const { t, language } = useI18n();
  const { user, authReady, signInWithGoogle } = useFirebaseAuth();

  // Feed state
  const [feed, setFeed] = useState<NewsFeedResponse | null>(null);
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Filters & search
  const [activeCategory, setActiveCategory] = useState<'all' | NewsCategoryId>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [timeframe, setTimeframe] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [sortBy, setSortBy] = useState<'latest' | 'relevant' | 'category' | 'location'>('latest');
  const [filterState, setFilterState] = useState<string>('All India');
  const [filterDistrict, setFilterDistrict] = useState<string>('All');
  const [filterSource, setFilterSource] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Personalization, bookmarks, notifications
  const [prefs, setPrefs] = useState<NewsPersonalizationPrefs>(() => loadLocalNewsPrefs());
  const [savedArticles, setSavedArticles] = useState<SavedArticleDoc[]>([]);
  const [notifications, setNotifications] = useState<NewsNotificationDoc[]>([]);
  const [savingBookmarkId, setSavingBookmarkId] = useState<string | null>(null);

  // Modals / Drawers
  const [aiArticle, setAiArticle] = useState<NewsArticle | null>(null);
  const [prefsModalOpen, setPrefsModalOpen] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'saved' | 'alerts' | 'sources'>('none');
  const [sourcesMeta, setSourcesMeta] = useState<{
    sources: Array<{ id: string; name: string; authorityLabel: string; region: string; publisherDomain: string }>;
    logs: NewsFetchLog[];
    lastSuccessfulRefresh: string | null;
    nextScheduledRefresh: string | null;
    cachedArticleCount: number;
  } | null>(null);

  // 23-language translation toggle
  const [translateMode, setTranslateMode] = useState<'translated' | 'original'>('translated');
  const [translatedMap, setTranslatedMap] = useState<Record<string, { title: string; summary: string }>>({});
  const [translating, setTranslating] = useState(false);
  const translatingKeyRef = useRef<string>('');

  const activeLanguageOption = useMemo(
    () => languageOptions.find((l) => l.code === language) || languageOptions[0],
    [language],
  );

  const savedArticleIdSet = useMemo(
    () => new Set(savedArticles.map((s) => s.articleId)),
    [savedArticles],
  );

  const unreadAlertsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const showToast = useCallback((msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Load Firestore user data when signed in
  useEffect(() => {
    if (!authReady) return;
    if (!user?.uid) {
      setSavedArticles([]);
      setNotifications([]);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const [saved, remotePrefs, notifs] = await Promise.all([
          newsFirestore.getSavedArticles(user.uid),
          newsFirestore.getUserNewsPreferences(user.uid),
          newsFirestore.getNewsNotifications(user.uid),
        ]);
        if (cancelled) return;
        setSavedArticles(saved);
        if (remotePrefs) {
          setPrefs(remotePrefs);
          saveLocalNewsPrefs(remotePrefs);
        }
        setNotifications(notifs);
      } catch (err) {
        console.warn('[News] Could not load user cloud news state:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid]);

  // Fetch live news feed whenever filters or personalization change
  const loadFeed = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const data = await fetchLiveNewsFeed({
          q: debouncedQuery || undefined,
          category: activeCategory,
          state: filterState,
          district: filterDistrict,
          source: filterSource,
          timeframe,
          sort: sortBy,
          page: targetPage,
          limit: 18,
          prefs,
        });
        setFeed(data);
        setArticles((prev) => (append ? [...prev, ...data.articles] : data.articles));

        // Sync opt-in alerts strictly when enabled & signed in (deduplicated by articleId)
        if (!append && user?.uid && prefs.notificationsEnabled && data.articles.length > 0) {
          const pool = [...data.breakingNews, ...data.articles.slice(0, 12)];
          void newsFirestore
            .syncOptInNewsNotifications(user.uid, prefs, pool, notifications)
            .then((updated) => setNotifications(updated))
            .catch(() => {});
        }
      } catch (err: any) {
        setError(err?.message || 'Unable to load live agricultural news right now.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      debouncedQuery,
      activeCategory,
      filterState,
      filterDistrict,
      filterSource,
      timeframe,
      sortBy,
      prefs.state,
      prefs.district,
      prefs.crops.join(','),
      prefs.categories.join(','),
      prefs.interests.join(','),
      user?.uid,
    ],
  );

  useEffect(() => {
    void loadFeed(1, false);
  }, [loadFeed]);

  // Auto-refresh quietly every 15 minutes while page is open
  useEffect(() => {
    const id = window.setInterval(() => {
      void loadFeed(1, false);
    }, 15 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [loadFeed]);

  // Translate visible top articles when a non-English language is selected & translation mode is enabled
  useEffect(() => {
    if (language === 'en' || translateMode === 'original' || articles.length === 0) {
      return;
    }

    const targets = articles
      .slice(0, 10)
      .filter((a) => !translatedMap[`${a.id}:${language}`])
      .map((a) => ({ id: a.id, title: a.title, summary: a.summary }));

    if (targets.length === 0) return;

    const batchKey = `${language}:${targets.map((t) => t.id).join(',')}`;
    if (translatingKeyRef.current === batchKey) return;
    translatingKeyRef.current = batchKey;

    let cancelled = false;
    setTranslating(true);
    void translateArticlesBatch(targets, language)
      .then((results) => {
        if (cancelled) return;
        setTranslatedMap((prev) => {
          const next = { ...prev };
          for (const item of results) {
            next[`${item.articleId}:${language}`] = {
              title: item.title,
              summary: item.summary,
            };
          }
          return next;
        });
      })
      .catch(() => {
        // Keep original text gracefully if translation temporarily unavailable
      })
      .finally(() => {
        if (!cancelled) setTranslating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [articles, language, translateMode, translatedMap]);

  const getDisplayText = useCallback(
    (article: NewsArticle): { title: string; summary: string; isTranslated: boolean } => {
      if (language !== 'en' && translateMode === 'translated') {
        const hit = translatedMap[`${article.id}:${language}`];
        if (hit) {
          return { title: hit.title, summary: hit.summary, isTranslated: true };
        }
      }
      return { title: article.title, summary: article.summary, isTranslated: false };
    },
    [language, translateMode, translatedMap],
  );

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await triggerNewsRefresh();
      if (res.cooldownRemainingSec) {
        showToast(`Feed is up to date. Next manual refresh in ${res.cooldownRemainingSec}s.`);
      } else {
        await loadFeed(1, false);
        showToast(`Refreshed ${res.totalArticles} verified agricultural articles.`);
      }
    } catch (err: any) {
      showToast(err?.message || 'Could not refresh news feed.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleToggleBookmark = async (article: NewsArticle) => {
    if (!user?.uid) {
      showToast('Sign in with Google to save bookmarks across your devices.');
      try {
        await signInWithGoogle();
      } catch {
        // user cancelled popup
      }
      return;
    }

    setSavingBookmarkId(article.id);
    try {
      if (savedArticleIdSet.has(article.id)) {
        await newsFirestore.removeArticleBookmark(user.uid, article.id);
        setSavedArticles((prev) => prev.filter((s) => s.articleId !== article.id));
        showToast('Removed from saved articles.');
      } else {
        const docItem = await newsFirestore.saveArticleBookmark(user.uid, article);
        setSavedArticles((prev) => [docItem, ...prev.filter((s) => s.articleId !== article.id)]);
        showToast('Article saved to your bookmarks.');
      }
    } catch (err: any) {
      showToast(err?.message || 'Unable to update bookmark.');
    } finally {
      setSavingBookmarkId(null);
    }
  };

  const handleSavePrefs = async (nextPrefs: NewsPersonalizationPrefs) => {
    setPrefs(nextPrefs);
    saveLocalNewsPrefs(nextPrefs);
    if (user?.uid) {
      await newsFirestore.saveUserNewsPreferences(user.uid, nextPrefs);
      showToast('News preferences & alert settings saved to your account.');
    } else {
      showToast('News feed personalized for this device.');
    }
    setSortBy('relevant');
    setPage(1);
  };

  const handleOpenSourcesDrawer = async () => {
    setActiveDrawer('sources');
    try {
      const meta = await fetchNewsSourcesMeta();
      setSourcesMeta(meta);
    } catch {
      // ignore
    }
  };

  const handleClearAllFilters = () => {
    setActiveCategory('all');
    setSearchInput('');
    setDebouncedQuery('');
    setTimeframe('all');
    setSortBy('latest');
    setFilterState('All India');
    setFilterDistrict('All');
    setFilterSource('all');
    setPage(1);
  };

  const isHomeDefaultView =
    activeCategory === 'all' &&
    !debouncedQuery &&
    timeframe === 'all' &&
    filterState === 'All India' &&
    filterDistrict === 'All' &&
    filterSource === 'all';

  const leadArticle = isHomeDefaultView && articles.length > 0 ? articles[0] : null;
  const secondaryArticles = isHomeDefaultView && articles.length > 1 ? articles.slice(1, 4) : [];
  const mainListArticles = isHomeDefaultView && articles.length > 4 ? articles.slice(4) : articles;

  const hasActivePersonalization = Boolean(
    prefs.district ||
      (prefs.state && prefs.state !== 'All India') ||
      prefs.crops.length > 0 ||
      prefs.categories.length > 0 ||
      prefs.interests.length > 0,
  );

  const renderArticleCard = (article: NewsArticle, variant: 'card' | 'compact' = 'card') => {
    const display = getDisplayText(article);
    const isSaved = savedArticleIdSet.has(article.id);
    const policyText = policyStatusLabel(article.policyStatus);

    return (
      <article
        key={article.id}
        className="group bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col justify-between transition-colors hover:border-[#176B4D]/50"
      >
        <div>
          {variant === 'card' && (
            <a
              href={article.canonicalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block"
            >
              <NewsArticleVisual
                imageUrl={article.imageUrl}
                title={display.title}
                category={article.category}
                sourceName={article.sourceName}
                variant="card"
              />
            </a>
          )}

          <div className="p-4 sm:p-5 space-y-2.5">
            {/* Unboxed editorial metadata */}
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-stone-500">
              <span className="font-semibold text-[#176B4D]">
                {getLocalizedNewsCategory(article.category, language)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-stone-700 font-medium truncate max-w-[170px]">
                {article.sourceName}
              </span>
              <span aria-hidden="true">·</span>
              <time dateTime={article.publishedAt} className="tabular-nums">
                {formatNewsTimestamp(article.publishedAt)}
              </time>
            </div>

            <h3 className="text-base sm:text-[17px] font-semibold text-stone-900 leading-snug line-clamp-3 group-hover:text-[#14532D] transition-colors">
              <a
                href={article.canonicalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="focus:outline-none focus-visible:underline"
              >
                {display.title}
              </a>
            </h3>

            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed line-clamp-3">
              {display.summary}
            </p>

            {/* Location & Policy Stage inline text */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-[11px] text-stone-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-stone-400" />
                {article.location}
              </span>
              {policyText && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-teal-800">{policyText}</span>
                </>
              )}
              {article.matchReasons && article.matchReasons.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#176B4D]">
                    {article.matchReasons[0]}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Action Row */}
        <div className="px-4 sm:px-5 py-3 border-t border-stone-100 bg-stone-50/60 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setAiArticle(article)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#EBF5EF] text-[#14532D] hover:bg-[#D8EDE0] transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {t('news.explainWithAi')}
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={savingBookmarkId === article.id}
              onClick={() => void handleToggleBookmark(article)}
              className={`p-2 rounded-lg transition-colors ${
                isSaved
                  ? 'text-[#176B4D] bg-[#EBF5EF]'
                  : 'text-stone-500 hover:text-stone-900 hover:bg-stone-200/60'
              }`}
              aria-label={isSaved ? t('news.bookmarked') : t('news.bookmark')}
              title={isSaved ? t('news.bookmarked') : t('news.bookmark')}
            >
              {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
            </button>
            <a
              href={article.canonicalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:text-[#14532D] hover:bg-stone-200/50 rounded-lg transition-colors whitespace-nowrap"
              title={t('news.readFullArticle')}
            >
              {t('news.readFullArticle')}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 pb-20 space-y-6">
      {/* 1. EDITORIAL MASTHEAD & LIVE FRESHNESS BAR */}
      <header className="pt-2 pb-5 border-b border-stone-200 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
              <span className="font-semibold text-[#176B4D]">{t('news.eyebrow')}</span>
              <span aria-hidden="true">·</span>
              <span>
                {feed?.isLiveData
                  ? `${feed.activeSourceCount}/${feed.totalSourceCount} · ${t('news.liveFeed')}`
                  : t('common.loading')}
              </span>
              {feed?.lastSuccessfulRefresh && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3" />
                    {t('news.lastUpdated')}: {formatExactDateTime(feed.lastSuccessfulRefresh)}
                  </span>
                </>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 [text-wrap:balance]">
              {t('news.title')}
            </h1>
            <p className="text-sm text-stone-600 leading-relaxed">
              {t('news.subtitle')}
            </p>
          </div>

          {/* Primary Operational Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleManualRefresh()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#176B4D] text-white hover:bg-[#12553D] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? t('common.loading') : t('news.refreshFeed')}
            </button>

            <button
              type="button"
              onClick={() => setPrefsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-stone-300 bg-white text-stone-800 hover:border-[#176B4D] transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#176B4D]" />
              {t('news.personalize')}
              {hasActivePersonalization && (
                <span className="text-[11px] text-[#176B4D] tabular-nums">
                  ({prefs.district || prefs.state})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveDrawer('saved')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-stone-300 bg-white text-stone-800 hover:border-[#176B4D] transition-colors whitespace-nowrap"
            >
              <Bookmark className="w-3.5 h-3.5 text-[#176B4D]" />
              {t('news.savedTab')} ({savedArticles.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveDrawer('alerts')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-stone-300 bg-white text-stone-800 hover:border-[#176B4D] transition-colors whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5 text-[#176B4D]" />
              {t('sat.tabAlerts')}{unreadAlertsCount > 0 ? ` (${unreadAlertsCount})` : ''}
            </button>

            <button
              type="button"
              onClick={() => void handleOpenSourcesDrawer()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 transition-colors whitespace-nowrap"
            >
              <Radio className="w-3.5 h-3.5 text-[#176B4D]" />
              {t('predictor.dataSource')}
            </button>
          </div>
        </div>

        {/* Language Toggle Bar (when app language is non-English) */}
        {language !== 'en' && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#F4FAF6] border border-[#D4E9DC] text-xs">
            <div className="flex items-center gap-2 text-[#14532D]">
              <Languages className="w-4 h-4 shrink-0" />
              <span>
                <strong>{activeLanguageOption.native}</strong>
                {translating && ` — ${t('news.translatingFeed')}`}
              </span>
            </div>
            <div className="inline-flex items-center gap-1 p-0.5 bg-white border border-stone-200 rounded-md">
              <button
                type="button"
                onClick={() => setTranslateMode('translated')}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                  translateMode === 'translated'
                    ? 'bg-[#176B4D] text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {t('common.showTranslated')} ({activeLanguageOption.native})
              </button>
              <button
                type="button"
                onClick={() => setTranslateMode('original')}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                  translateMode === 'original'
                    ? 'bg-[#176B4D] text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {t('common.showOriginal')}
              </button>
            </div>
          </div>
        )}

        {statusNotice && (
          <div className="px-4 py-2.5 rounded-lg bg-stone-900 text-white text-xs font-medium flex items-center justify-between gap-2">
            <span>{statusNotice}</span>
            <button type="button" onClick={() => setStatusNotice(null)} className="text-stone-300 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </header>

      {/* 2. DEDICATED BREAKING AGRICULTURE NEWS (Only when genuinely qualified) */}
      {feed && feed.breakingNews.length > 0 && !debouncedQuery && (
        <section
          aria-label="Breaking agriculture news"
          className="rounded-xl border border-amber-300/80 bg-[#FFFDF7] p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-200/80">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-amber-950">
              <AlertCircle className="w-4 h-4 text-amber-700" />
              <span>BREAKING AGRICULTURE UPDATES</span>
              <span aria-hidden="true" className="text-amber-400">·</span>
              <span className="font-normal text-amber-800">
                Verified recent MSP, policy, and severe weather dispatches
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {feed.breakingNews.slice(0, 3).map((item) => {
              const display = getDisplayText(item);
              return (
                <article key={item.id} className="space-y-1.5 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="text-[11px] text-amber-900 flex flex-wrap items-center gap-x-1.5">
                      <span className="font-semibold">{item.breakingReason || 'Urgent Dispatch'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.sourceName}</span>
                      <span aria-hidden="true">·</span>
                      <time className="tabular-nums">{formatExactDateTime(item.publishedAt)}</time>
                    </div>
                    <h3 className="text-sm font-semibold text-stone-900 leading-snug">
                      <a
                        href={item.canonicalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-[#14532D] hover:underline"
                      >
                        {display.title}
                      </a>
                    </h3>
                  </div>
                  <div className="flex items-center gap-3 pt-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setAiArticle(item)}
                      className="inline-flex items-center gap-1 font-semibold text-[#176B4D] hover:underline"
                    >
                      <Sparkles className="w-3 h-3" />
                      Explain with AI
                    </button>
                    <a
                      href={item.canonicalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-stone-600 hover:text-stone-900"
                    >
                      Source
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. CATEGORY NAVIGATION BAR (10 Categories + All) */}
      <nav aria-label="News categories" className="overflow-x-auto pb-1 -mx-1 px-1">
        <div className="flex items-center gap-1.5 min-w-max">
          {NEWS_CATEGORY_LIST.map((cat) => {
            const active = activeCategory === cat.id;
            const count = feed?.categoryCounts?.[cat.id] ?? 0;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setActiveCategory(cat.id);
                  setPage(1);
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#176B4D] text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200/80 hover:text-stone-900'
                }`}
              >
                <span>{getLocalizedNewsCategory(cat.id, language)}</span>
                {feed && (
                  <span
                    className={`text-[11px] tabular-nums ${
                      active ? 'text-emerald-100' : 'text-stone-500'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* 4. COMPREHENSIVE SEARCH & FILTER TOOLBAR */}
      <section className="bg-white border border-stone-200 rounded-xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5">
          {/* Search input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t('news.searchPlaceholder')}
              className="w-full h-10 pl-10 pr-9 text-sm rounded-lg border border-stone-300 bg-white text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#176B4D]/25 focus:border-[#176B4D]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700"
                aria-label={t('language.clearSearch')}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Timeframe segmented control */}
          <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg shrink-0 self-start md:self-auto">
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: 'today', label: 'Today' },
                { id: '7d', label: '7 Days' },
                { id: '30d', label: '30 Days' },
              ] as const
            ).map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => {
                  setTimeframe(tf.id);
                  setPage(1);
                }}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  timeframe === tf.id
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          {/* Sort & Filter Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Sort articles"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as any);
                setPage(1);
              }}
              className="h-10 px-3 text-xs font-medium rounded-lg border border-stone-300 bg-white text-stone-800 focus:outline-none focus:border-[#176B4D]"
            >
              <option value="latest">Sort: Latest First</option>
              <option value="relevant">Sort: Most Relevant</option>
              <option value="category">Sort: Category</option>
              <option value="location">Sort: Location (Karnataka First)</option>
            </select>

            <button
              type="button"
              onClick={() => setShowAdvancedFilters((s) => !s)}
              className={`h-10 px-3 inline-flex items-center gap-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                showAdvancedFilters || filterState !== 'All India' || filterDistrict !== 'All' || filterSource !== 'all'
                  ? 'bg-[#EBF5EF] border-[#176B4D] text-[#14532D]'
                  : 'bg-white border-stone-300 text-stone-700 hover:border-stone-400'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              Region & Source
            </button>
          </div>
        </div>

        {/* Expandable Location & Source Filters */}
        {showAdvancedFilters && (
          <div className="pt-3 border-t border-stone-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-stone-500 mb-1">State</label>
              <select
                value={filterState}
                onChange={(e) => {
                  setFilterState(e.target.value);
                  if (e.target.value !== 'Karnataka') setFilterDistrict('All');
                  setPage(1);
                }}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-stone-300 bg-white text-stone-900"
              >
                {INDIAN_STATES_LIST.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-stone-500 mb-1">
                Karnataka District
              </label>
              <select
                value={filterDistrict}
                onChange={(e) => {
                  setFilterDistrict(e.target.value);
                  if (e.target.value !== 'All') setFilterState('Karnataka');
                  setPage(1);
                }}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-stone-300 bg-white text-stone-900"
              >
                <option value="All">All Districts</option>
                {KARNATAKA_DISTRICTS_LIST.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-stone-500 mb-1">
                Publisher / Source
              </label>
              <select
                value={filterSource}
                onChange={(e) => {
                  setFilterSource(e.target.value);
                  setPage(1);
                }}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-stone-300 bg-white text-stone-900"
              >
                <option value="all">All Verified Sources</option>
                {(feed?.availableSources || []).map((src) => (
                  <option key={src.id} value={src.id}>
                    {src.name} ({src.articleCount})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </section>

      {/* 5. LOADING / ERROR STATES */}
      {loading && (
        <div className="py-16 flex flex-col items-center justify-center text-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#176B4D]" />
          <p className="text-sm font-semibold text-stone-800">
            {t('common.loading')}
          </p>
          <p className="text-xs text-stone-500">
            {t('news.subtitle')}
          </p>
        </div>
      )}

      {error && !loading && (
        <div className="rounded-xl border border-red-200 bg-red-50/70 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-red-950">{t('common.errorTitle')}</h2>
              <p className="text-xs text-red-800 mt-1">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadFeed(1, false)}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#176B4D] text-white hover:bg-[#12553D] whitespace-nowrap"
          >
            {t('common.retry')}
          </button>
        </div>
      )}

      {/* 6. SEARCH-EMPTY STATE WITH HELPFUL SUGGESTIONS */}
      {!loading && !error && articles.length === 0 && (
        <section className="rounded-xl border border-stone-200 bg-white p-8 sm:p-10 text-center space-y-4">
          <Newspaper className="w-10 h-10 text-stone-400 mx-auto" />
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-semibold text-stone-900">
              {t('news.noArticles')}
            </h2>
            <p className="text-xs sm:text-sm text-stone-600">
              {t('news.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {SEARCH_SUGGESTIONS.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  setActiveCategory('all');
                  setTimeframe('all');
                  setFilterState('All India');
                  setFilterDistrict('All');
                  setFilterSource('all');
                  setSearchInput(term);
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-300 bg-stone-50 text-stone-800 hover:border-[#176B4D] hover:text-[#14532D] transition-colors"
              >
                {term}
              </button>
            ))}
          </div>
          <div>
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#176B4D] text-white hover:bg-[#12553D]"
            >
              Reset All Filters
            </button>
          </div>
        </section>
      )}

      {/* 7. EDITORIAL 3-TIER NEWS HOME (Lead + Secondary + Karnataka + Markets + Recommended) */}
      {!loading && !error && articles.length > 0 && (
        <div className="space-y-8">
          {/* Tier 1: Lead Story & Top Headlines (Home Default View) */}
          {leadArticle && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Dominant Lead Story */}
              {(() => {
                const leadDisplay = getDisplayText(leadArticle);
                const leadSaved = savedArticleIdSet.has(leadArticle.id);
                const leadPolicy = policyStatusLabel(leadArticle.policyStatus);
                return (
                  <article className="lg:col-span-7 group bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col justify-between">
                    <div>
                      <a
                        href={leadArticle.canonicalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block h-56 sm:h-72 overflow-hidden"
                      >
                        <NewsArticleVisual
                          imageUrl={leadArticle.imageUrl}
                          title={leadDisplay.title}
                          category={leadArticle.category}
                          sourceName={leadArticle.sourceName}
                          variant="lead"
                        />
                      </a>
                      <div className="p-5 sm:p-6 space-y-3">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
                          <span className="font-semibold text-[#176B4D]">
                            Top Story · {getLocalizedNewsCategory(leadArticle.category, language)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-stone-700">{leadArticle.sourceName}</span>
                          <span aria-hidden="true">·</span>
                          <time className="tabular-nums">
                            {formatNewsTimestamp(leadArticle.publishedAt)}
                          </time>
                          <span aria-hidden="true">·</span>
                          <span>{leadArticle.location}</span>
                          {leadPolicy && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-teal-800">{leadPolicy}</span>
                            </>
                          )}
                        </div>
                        <h2 className="text-xl sm:text-2xl font-bold text-stone-900 leading-tight [text-wrap:balance] group-hover:text-[#14532D] transition-colors">
                          <a
                            href={leadArticle.canonicalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {leadDisplay.title}
                          </a>
                        </h2>
                        <p className="text-sm sm:text-[15px] text-stone-600 leading-relaxed">
                          {leadDisplay.summary}
                        </p>
                      </div>
                    </div>

                    <div className="px-5 sm:px-6 py-3.5 border-t border-stone-100 bg-stone-50/70 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setAiArticle(leadArticle)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#176B4D] text-white hover:bg-[#12553D] transition-colors whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {t('news.explainWithAi')}
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleBookmark(leadArticle)}
                          className={`inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                            leadSaved
                              ? 'border-[#176B4D] bg-[#EBF5EF] text-[#14532D]'
                              : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-100'
                          }`}
                        >
                          {leadSaved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                          {leadSaved ? t('news.bookmarked') : t('news.bookmark')}
                        </button>
                        <a
                          href={leadArticle.canonicalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-stone-300 bg-white text-stone-800 hover:border-[#176B4D] transition-colors whitespace-nowrap"
                        >
                          {t('news.readFullArticle')}
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })()}

              {/* Right Column: Secondary Top Headlines */}
              <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-5 flex flex-col justify-between divide-y divide-stone-200">
                <div className="pb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-stone-900">Latest Headlines</h2>
                  <span className="text-xs text-stone-500 tabular-nums">
                    {feed?.total ?? articles.length} verified reports
                  </span>
                </div>

                {secondaryArticles.map((item) => {
                  const d = getDisplayText(item);
                  const saved = savedArticleIdSet.has(item.id);
                  return (
                    <article key={item.id} className="py-3.5 first:pt-3 last:pb-0 flex gap-3.5 items-start">
                      <a
                        href={item.canonicalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg overflow-hidden shrink-0"
                      >
                        <NewsArticleVisual
                          imageUrl={item.imageUrl}
                          title={d.title}
                          category={item.category}
                          sourceName={item.sourceName}
                          variant="compact"
                        />
                      </a>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-[11px] text-stone-500 flex flex-wrap items-center gap-x-1.5">
                          <span className="font-semibold text-[#176B4D]">
                            {getLocalizedNewsCategory(item.category, language)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[130px]">{item.sourceName}</span>
                          <span aria-hidden="true">·</span>
                          <time className="tabular-nums">{formatNewsTimestamp(item.publishedAt)}</time>
                        </div>
                        <h3 className="text-sm font-semibold text-stone-900 leading-snug line-clamp-2 hover:text-[#14532D]">
                          <a href={item.canonicalUrl} target="_blank" rel="noopener noreferrer">
                            {d.title}
                          </a>
                        </h3>
                        <div className="flex items-center gap-3 pt-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setAiArticle(item)}
                            className="inline-flex items-center gap-1 font-semibold text-[#176B4D] hover:underline"
                          >
                            <Sparkles className="w-3 h-3" />
                            Explain with AI
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleBookmark(item)}
                            className="text-stone-500 hover:text-stone-900"
                          >
                            {saved ? 'Saved' : 'Save'}
                          </button>
                          <a
                            href={item.canonicalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-stone-500 hover:text-stone-900 inline-flex items-center gap-0.5"
                          >
                            Read <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* Tier 2A: Personalized Recommended Strip (when user has set preferences) */}
          {isHomeDefaultView && feed && feed.recommendedArticles.length > 0 && (
            <section className="space-y-3 pt-2 border-t border-stone-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-stone-900">
                    Recommended for Your Farm
                  </h2>
                  <p className="text-xs text-stone-500">
                    Prioritized for {[prefs.district, prefs.state, ...prefs.crops.slice(0, 3)].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPrefsModalOpen(true)}
                  className="text-xs font-semibold text-[#176B4D] hover:underline"
                >
                  Edit preferences
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {feed.recommendedArticles.slice(0, 3).map((item) => renderArticleCard(item))}
              </div>
            </section>
          )}

          {/* Tier 2B: Karnataka Desk & Market Pulse Side-by-Side Editorial Spotlights */}
          {isHomeDefaultView &&
            feed &&
            (feed.karnatakaHighlights.length > 0 || feed.marketHighlights.length > 0) && (
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 border-t border-stone-200">
                {/* Karnataka Agriculture Desk */}
                <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-stone-200">
                    <div>
                      <h2 className="text-base font-bold text-stone-900">
                        Karnataka Agriculture Desk
                      </h2>
                      <p className="text-xs text-stone-500">
                        District updates, APMC yards, horticulture, irrigation & state schemes
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategory('karnataka-agriculture');
                        setPage(1);
                      }}
                      className="text-xs font-semibold text-[#176B4D] hover:underline whitespace-nowrap"
                    >
                      View all
                    </button>
                  </div>

                  <div className="divide-y divide-stone-100">
                    {feed.karnatakaHighlights.slice(0, 4).map((item) => {
                      const d = getDisplayText(item);
                      return (
                        <article key={item.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                          <div className="text-[11px] text-stone-500 flex flex-wrap items-center gap-x-1.5">
                            <span className="font-semibold text-[#176B4D]">{item.location}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.sourceName}</span>
                            <span aria-hidden="true">·</span>
                            <time className="tabular-nums">{formatNewsTimestamp(item.publishedAt)}</time>
                          </div>
                          <h3 className="text-sm font-semibold text-stone-900 leading-snug hover:text-[#14532D]">
                            <a href={item.canonicalUrl} target="_blank" rel="noopener noreferrer">
                              {d.title}
                            </a>
                          </h3>
                          <div className="flex items-center gap-3 pt-0.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => setAiArticle(item)}
                              className="inline-flex items-center gap-1 font-semibold text-[#176B4D] hover:underline"
                            >
                              <Sparkles className="w-3 h-3" />
                              Explain with Krishi AI
                            </button>
                            <a
                              href={item.canonicalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-stone-500 hover:text-stone-900 inline-flex items-center gap-0.5"
                            >
                              Original <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>

                {/* Mandi & Market Updates */}
                <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-stone-200">
                    <div>
                      <h2 className="text-base font-bold text-stone-900">
                        Mandi & Commodity Market Pulse
                      </h2>
                      <p className="text-xs text-stone-500">
                        Crop rates, APMC arrivals, e-NAM, export policy & wholesale trends
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategory('mandi-markets');
                        setPage(1);
                      }}
                      className="text-xs font-semibold text-[#176B4D] hover:underline whitespace-nowrap"
                    >
                      View all
                    </button>
                  </div>

                  <div className="divide-y divide-stone-100">
                    {feed.marketHighlights.slice(0, 4).map((item) => {
                      const d = getDisplayText(item);
                      return (
                        <article key={item.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                          <div className="text-[11px] text-stone-500 flex flex-wrap items-center gap-x-1.5">
                            <span className="font-semibold text-amber-900">{item.sourceName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.location}</span>
                            <span aria-hidden="true">·</span>
                            <time className="tabular-nums">{formatNewsTimestamp(item.publishedAt)}</time>
                          </div>
                          <h3 className="text-sm font-semibold text-stone-900 leading-snug hover:text-[#14532D]">
                            <a href={item.canonicalUrl} target="_blank" rel="noopener noreferrer">
                              {d.title}
                            </a>
                          </h3>
                          <div className="flex items-center gap-3 pt-0.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => setAiArticle(item)}
                              className="inline-flex items-center gap-1 font-semibold text-[#176B4D] hover:underline"
                            >
                              <Sparkles className="w-3 h-3" />
                              Explain with Krishi AI
                            </button>
                            <a
                              href={item.canonicalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-stone-500 hover:text-stone-900 inline-flex items-center gap-0.5"
                            >
                              Original <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}

          {/* Tier 3: Full Filterable Article Grid */}
          <section className="space-y-4 pt-2 border-t border-stone-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-stone-900">
                {activeCategory === 'all'
                  ? debouncedQuery
                    ? `Search results for “${debouncedQuery}”`
                    : 'All Agricultural Dispatches'
                  : getLocalizedNewsCategory(activeCategory, language)}
              </h2>
              <span className="text-xs text-stone-500 tabular-nums">
                Showing {articles.length} of {feed?.total ?? articles.length} articles
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {mainListArticles.map((article) => renderArticleCard(article))}
            </div>

            {feed?.hasMore && (
              <div className="pt-4 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => {
                    const nextPage = page + 1;
                    setPage(nextPage);
                    void loadFeed(nextPage, true);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg border border-stone-300 bg-white text-stone-800 hover:border-[#176B4D] hover:text-[#14532D] disabled:opacity-60 transition-colors"
                >
                  {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {loadingMore ? 'Loading more articles…' : 'Load More Verified Articles'}
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {/* MODALS & DRAWERS */}
      <NewsAiModal
        article={aiArticle}
        language={language}
        onClose={() => setAiArticle(null)}
      />

      <NewsPersonalizationModal
        open={prefsModalOpen}
        initialPrefs={prefs}
        isSignedIn={Boolean(user)}
        onSave={handleSavePrefs}
        onClose={() => setPrefsModalOpen(false)}
      />

      {/* Saved Articles / Alerts / Sources Slide-Over Drawer */}
      {activeDrawer !== 'none' && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveDrawer('none');
          }}
        >
          <div className="bg-white w-full max-w-md h-full border-l border-stone-200 shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between bg-[#F7FAF8]">
              <h2 className="text-base font-bold text-stone-900">
                {activeDrawer === 'saved'
                  ? `Saved Articles (${savedArticles.length})`
                  : activeDrawer === 'alerts'
                  ? 'Agricultural News Alerts'
                  : 'Verified Sources & Fetch Logs'}
              </h2>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                className="p-2 rounded-lg text-stone-500 hover:bg-stone-200/60"
                aria-label="Close panel"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Saved Bookmarks */}
              {activeDrawer === 'saved' && (
                <>
                  {!user ? (
                    <div className="p-5 rounded-xl border border-stone-200 bg-stone-50 text-center space-y-3">
                      <Bookmark className="w-8 h-8 text-[#176B4D] mx-auto" />
                      <p className="text-sm font-semibold text-stone-900">
                        Sign in to view & sync saved articles
                      </p>
                      <p className="text-xs text-stone-600">
                        Your bookmarked policy updates, weather advisories, and market reports are stored securely in your Krishi Rakshak account.
                      </p>
                      <button
                        type="button"
                        onClick={() => void signInWithGoogle()}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#176B4D] text-white hover:bg-[#12553D]"
                      >
                        Sign in with Google
                      </button>
                    </div>
                  ) : savedArticles.length === 0 ? (
                    <div className="py-12 text-center space-y-2 text-stone-500">
                      <Bookmark className="w-8 h-8 mx-auto text-stone-300" />
                      <p className="text-sm font-medium text-stone-700">No saved articles yet</p>
                      <p className="text-xs">Tap the bookmark icon on any article to keep it for later reading.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-stone-200">
                      {savedArticles.map((saved) => (
                        <div key={saved.id} className="py-3.5 first:pt-0 space-y-1.5">
                          <div className="text-[11px] text-stone-500 flex items-center gap-1.5">
                            <span className="font-semibold text-[#176B4D]">{saved.sourceName}</span>
                            <span>·</span>
                            <time className="tabular-nums">{formatNewsTimestamp(saved.publishedAt)}</time>
                          </div>
                          <a
                            href={saved.canonicalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block text-sm font-semibold text-stone-900 hover:text-[#14532D] leading-snug"
                          >
                            {saved.title}
                          </a>
                          <div className="flex items-center justify-between pt-1">
                            <a
                              href={saved.canonicalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#176B4D] hover:underline"
                            >
                              Open Original <ExternalLink className="w-3 h-3" />
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                if (!user?.uid) return;
                                void newsFirestore
                                  .removeArticleBookmark(user.uid, saved.articleId)
                                  .then(() => {
                                    setSavedArticles((prev) =>
                                      prev.filter((s) => s.articleId !== saved.articleId),
                                    );
                                    showToast('Bookmark removed.');
                                  });
                              }}
                              className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-red-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* Opt-in Alerts */}
              {activeDrawer === 'alerts' && (
                <>
                  <div className="p-3.5 rounded-lg bg-[#F4FAF6] border border-[#CFE6D8] flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#14532D]">
                        Opt-in Alerts: {prefs.notificationsEnabled ? 'Enabled' : 'Off'}
                      </p>
                      <p className="text-[11px] text-stone-600 mt-0.5">
                        Only alerts on breaking MSP/weather updates or your subscribed categories.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDrawer('none');
                        setPrefsModalOpen(true);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#176B4D] text-white whitespace-nowrap"
                    >
                      Configure
                    </button>
                  </div>

                  {!user ? (
                    <div className="p-5 rounded-xl border border-stone-200 bg-stone-50 text-center space-y-3">
                      <p className="text-xs text-stone-600">
                        Sign in to enable deduplicated cloud alerts for your subscribed categories.
                      </p>
                      <button
                        type="button"
                        onClick={() => void signInWithGoogle()}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#176B4D] text-white"
                      >
                        Sign in with Google
                      </button>
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="py-10 text-center text-xs text-stone-500 space-y-1">
                      <Bell className="w-8 h-8 mx-auto text-stone-300" />
                      <p className="font-medium text-stone-700">No news alerts right now</p>
                      <p>Enable opt-in alerts in Personalize to track breaking weather, MSP, and Karnataka updates.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-stone-200">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`py-3.5 first:pt-0 space-y-1.5 ${n.read ? 'opacity-70' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500">
                            <span className="font-semibold text-[#176B4D]">{n.reason || n.sourceName}</span>
                            <time className="tabular-nums">{formatNewsTimestamp(n.createdAt)}</time>
                          </div>
                          <a
                            href={n.canonicalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block text-sm font-semibold text-stone-900 hover:text-[#14532D]"
                          >
                            {n.title}
                          </a>
                          <div className="flex items-center gap-3 pt-1 text-xs">
                            {!n.read && (
                              <button
                                type="button"
                                onClick={() => {
                                  void newsFirestore.markNotificationRead(n.id).then(() => {
                                    setNotifications((prev) =>
                                      prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)),
                                    );
                                  });
                                }}
                                className="inline-flex items-center gap-1 text-[#176B4D] font-medium hover:underline"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Mark read
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                void newsFirestore.deleteNotification(n.id).then(() => {
                                  setNotifications((prev) => prev.filter((x) => x.id !== n.id));
                                });
                              }}
                              className="text-stone-500 hover:text-red-700"
                            >
                              Dismiss
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* Sources & Fetch Logs */}
              {activeDrawer === 'sources' && (
                <div className="space-y-4">
                  <div className="text-xs text-stone-600 space-y-1 pb-3 border-b border-stone-200">
                    <p>
                      <strong>Last successful refresh:</strong>{' '}
                      {formatExactDateTime(sourcesMeta?.lastSuccessfulRefresh || feed?.lastSuccessfulRefresh || null)}
                    </p>
                    <p>
                      <strong>Next scheduled refresh:</strong>{' '}
                      {formatExactDateTime(sourcesMeta?.nextScheduledRefresh || feed?.nextScheduledRefresh || null)}
                    </p>
                    <p>
                      <strong>Cached deduplicated articles:</strong>{' '}
                      <span className="tabular-nums">{sourcesMeta?.cachedArticleCount ?? feed?.total ?? 0}</span>
                    </p>
                  </div>

                  <div className="divide-y divide-stone-200">
                    {(sourcesMeta?.logs || []).map((log) => (
                      <div key={log.sourceId} className="py-3 first:pt-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-stone-900">{log.sourceName}</span>
                          <span
                            className={`text-[11px] font-semibold ${
                              log.status === 'ok'
                                ? 'text-[#176B4D]'
                                : log.status === 'partial'
                                ? 'text-amber-700'
                                : 'text-red-700'
                            }`}
                          >
                            {log.status === 'ok' ? 'Live OK' : log.status === 'partial' ? 'Filtered' : 'Unavailable'}
                          </span>
                        </div>
                        <div className="text-[11px] text-stone-500 flex items-center gap-2 tabular-nums">
                          <span>Retained {log.retainedCount}/{log.fetchedCount}</span>
                          <span>·</span>
                          <span>{log.durationMs}ms</span>
                          <span>·</span>
                          <span>{formatNewsTimestamp(log.fetchedAt)}</span>
                        </div>
                        {log.error && <p className="text-[11px] text-red-600">{log.error}</p>}
                      </div>
                    ))}
                    {(!sourcesMeta?.logs || sourcesMeta.logs.length === 0) && (
                      <div className="flex items-center gap-2 text-xs text-stone-500 py-6">
                        <Globe className="w-4 h-4" />
                        <span>Refresh feed to inspect latest publisher fetch telemetry.</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
