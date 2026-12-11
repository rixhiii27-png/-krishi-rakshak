import {
  LOCALES,
  LANGUAGE_OPTIONS,
  translateKey,
  getMissingTranslationKeys,
  clearMissingTranslationKeys,
  type AppLanguage,
  type LanguageOption,
  type TranslationDictionary,
} from './locales';

export type { AppLanguage, LanguageOption, TranslationDictionary };
export type TranslationKey = string;

export { translateKey, getMissingTranslationKeys, clearMissingTranslationKeys };

export const languageOptions: LanguageOption[] = LANGUAGE_OPTIONS;

export const translations: Record<AppLanguage, TranslationDictionary> = LOCALES;

export function interpolate(value?: string, variables?: Record<string, string | number>): string {
  if (!value) return value ?? '';
  if (!variables) return value;
  return value.replace(/\{(\w+)\}/g, (_, key: string) =>
    String(variables[key] ?? `{${key}}`),
  );
}

export function isRtlLanguage(lang: AppLanguage): boolean {
  const opt = LANGUAGE_OPTIONS.find((l) => l.code === lang);
  return opt?.dir === 'rtl';
}

export function getLanguageBcp47(lang: AppLanguage): string {
  const opt = LANGUAGE_OPTIONS.find((l) => l.code === lang);
  return opt?.bcp47 || 'en-IN';
}

export function isValidAppLanguage(code: unknown): code is AppLanguage {
  return typeof code === 'string' && LANGUAGE_OPTIONS.some((l) => l.code === code);
}

/**
 * Locale-aware number formatter preserving exact numerical values.
 * Uses Indian numbering grouping (e.g. 1,25,000) via `-IN` locales with Latin numerals
 * for clean readability in agricultural prices, area, and indices.
 */
export function formatLocaleNumber(
  value: number,
  lang: AppLanguage,
  options?: Intl.NumberFormatOptions,
): string {
  if (!Number.isFinite(value)) return '—';
  const bcp47 = getLanguageBcp47(lang);
  try {
    return new Intl.NumberFormat(`${bcp47}-u-nu-latn`, options).format(value);
  } catch {
    try {
      return new Intl.NumberFormat('en-IN', options).format(value);
    } catch {
      return String(value);
    }
  }
}

export function formatLocaleCurrencyINR(
  amount: number,
  lang: AppLanguage,
  maximumFractionDigits = 0,
): string {
  if (!Number.isFinite(amount)) return '—';
  return formatLocaleNumber(amount, lang, {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits,
  });
}

export function formatLocalePercent(
  value: number,
  lang: AppLanguage,
  decimals = 0,
): string {
  if (!Number.isFinite(value)) return '—';
  return `${formatLocaleNumber(value, lang, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function formatLocaleDate(
  input: Date | string | number,
  lang: AppLanguage,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return typeof input === 'string' ? input : '—';
  const bcp47 = getLanguageBcp47(lang);
  const fmtOptions: Intl.DateTimeFormatOptions = options || {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  };
  try {
    return new Intl.DateTimeFormat(`${bcp47}-u-nu-latn`, fmtOptions).format(date);
  } catch {
    try {
      return new Intl.DateTimeFormat('en-IN', fmtOptions).format(date);
    } catch {
      return date.toDateString();
    }
  }
}

export function formatLocaleTime(
  input: Date | string | number,
  lang: AppLanguage,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return typeof input === 'string' ? input : '—';
  const bcp47 = getLanguageBcp47(lang);
  const fmtOptions: Intl.DateTimeFormatOptions = options || {
    hour: '2-digit',
    minute: '2-digit',
  };
  try {
    return new Intl.DateTimeFormat(`${bcp47}-u-nu-latn`, fmtOptions).format(date);
  } catch {
    try {
      return new Intl.DateTimeFormat('en-IN', fmtOptions).format(date);
    } catch {
      return date.toTimeString().slice(0, 5);
    }
  }
}

const UNIT_KEY_MAP: Record<string, string> = {
  kg: 'unit.kg',
  kilogram: 'unit.kg',
  quintal: 'unit.quintal',
  qtl: 'unit.quintal',
  tonne: 'unit.tonne',
  ton: 'unit.tonne',
  acre: 'unit.acre',
  acres: 'unit.acre',
  hectare: 'unit.hectare',
  ha: 'unit.hectare',
  litre: 'unit.litre',
  liter: 'unit.litre',
  l: 'unit.litre',
  bag: 'unit.bag',
  dozen: 'unit.dozen',
  piece: 'unit.piece',
  bunch: 'unit.bunch',
  box: 'unit.box',
  crate: 'unit.crate',
};

export function formatLocaleUnit(
  value: number,
  unit: string,
  lang: AppLanguage,
  decimals?: number,
): string {
  const normalized = (unit || '').trim().toLowerCase();
  const unitKey = UNIT_KEY_MAP[normalized];
  const localizedUnit = unitKey ? translateKey(lang, unitKey, unit) : unit;
  const formattedNum = formatLocaleNumber(
    value,
    lang,
    typeof decimals === 'number'
      ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals }
      : undefined,
  );
  return `${formattedNum} ${localizedUnit}`;
}
