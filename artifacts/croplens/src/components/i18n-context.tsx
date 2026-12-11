import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
} from 'react';
import {
  interpolate,
  languageOptions,
  isRtlLanguage,
  getLanguageBcp47,
  isValidAppLanguage,
  translateKey,
  formatLocaleNumber,
  formatLocaleCurrencyINR,
  formatLocalePercent,
  formatLocaleDate,
  formatLocaleTime,
  formatLocaleUnit,
  type AppLanguage,
  type LanguageOption,
  type TranslationKey,
} from '@/lib/i18n';

type I18nContextValue = {
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
  t: (key: TranslationKey, variables?: Record<string, string | number>) => string;
  languages: typeof languageOptions;
  isRtl: boolean;
  bcp47: string;
  currentLanguageOption: LanguageOption;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatCurrencyINR: (amount: number, maximumFractionDigits?: number) => string;
  formatPercent: (value: number, decimals?: number) => string;
  formatDate: (input: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  formatTime: (input: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  formatUnit: (value: number, unit: string, decimals?: number) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  language,
  setLanguage: setLanguageProp,
  children,
}: {
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
  children: ReactNode;
}) {
  const isRtl = useMemo(() => isRtlLanguage(language), [language]);
  const bcp47 = useMemo(() => getLanguageBcp47(language), [language]);

  const currentLanguageOption = useMemo(
    () => languageOptions.find((l) => l.code === language) || languageOptions[0],
    [language],
  );

  const setLanguage = useCallback(
    (nextLang: AppLanguage) => {
      if (!isValidAppLanguage(nextLang)) return;
      setLanguageProp(nextLang);
      try {
        window.dispatchEvent(
          new CustomEvent('krishi:language-changed', { detail: { language: nextLang } }),
        );
      } catch {
        // ignore in non-browser contexts
      }
    },
    [setLanguageProp],
  );

  // Allow Firestore profile loader to restore saved user language cleanly without resetting app state
  useEffect(() => {
    const handleRestore = (ev: Event) => {
      const customEv = ev as CustomEvent<{ language?: string }>;
      const restored = customEv?.detail?.language;
      if (isValidAppLanguage(restored) && restored !== language) {
        setLanguageProp(restored);
      }
    };
    window.addEventListener('krishi:restore-language', handleRestore);
    return () => window.removeEventListener('krishi:restore-language', handleRestore);
  }, [language, setLanguageProp]);

  const t = useCallback(
    (key: TranslationKey, variables?: Record<string, string | number>) => {
      const raw = translateKey(language, key);
      return interpolate(raw, variables);
    },
    [language],
  );

  const formatNumber = useCallback(
    (value: number, options?: Intl.NumberFormatOptions) => formatLocaleNumber(value, language, options),
    [language],
  );

  const formatCurrencyINR = useCallback(
    (amount: number, maximumFractionDigits = 0) =>
      formatLocaleCurrencyINR(amount, language, maximumFractionDigits),
    [language],
  );

  const formatPercent = useCallback(
    (value: number, decimals = 0) => formatLocalePercent(value, language, decimals),
    [language],
  );

  const formatDate = useCallback(
    (input: Date | string | number, options?: Intl.DateTimeFormatOptions) =>
      formatLocaleDate(input, language, options),
    [language],
  );

  const formatTime = useCallback(
    (input: Date | string | number, options?: Intl.DateTimeFormatOptions) =>
      formatLocaleTime(input, language, options),
    [language],
  );

  const formatUnit = useCallback(
    (value: number, unit: string, decimals?: number) =>
      formatLocaleUnit(value, unit, language, decimals),
    [language],
  );

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dataset.lang = language;
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    if (isRtl) {
      document.documentElement.classList.add('rtl-mode');
    } else {
      document.documentElement.classList.remove('rtl-mode');
    }
  }, [language, isRtl]);

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      t,
      languages: languageOptions,
      isRtl,
      bcp47,
      currentLanguageOption,
      formatNumber,
      formatCurrencyINR,
      formatPercent,
      formatDate,
      formatTime,
      formatUnit,
    }),
    [
      language,
      setLanguage,
      t,
      isRtl,
      bcp47,
      currentLanguageOption,
      formatNumber,
      formatCurrencyINR,
      formatPercent,
      formatDate,
      formatTime,
      formatUnit,
    ],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside I18nProvider');
  return value;
}
