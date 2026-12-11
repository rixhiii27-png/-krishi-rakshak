import { useEffect, useState } from 'react';
import { useI18n } from '@/components/i18n-context';
import type { AppLanguage } from '@/lib/i18n';

const STORAGE_PREFIX = 'krishi_dyn_tr_v1_';
const MAX_MEMORY_ENTRIES = 600;
const memoryCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string>>();

function hashKey(lang: string, text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) {
    h = ((h << 5) + h) ^ text.charCodeAt(i);
  }
  return `${lang}:${(h >>> 0).toString(36)}:${text.length}`;
}

function readCache(lang: string, text: string): string | null {
  const key = hashKey(lang, text);
  if (memoryCache.has(key)) return memoryCache.get(key) || null;
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (raw) {
      memoryCache.set(key, raw);
      return raw;
    }
  } catch {
    // ignore storage limits
  }
  return null;
}

function writeCache(lang: string, text: string, translated: string): void {
  const key = hashKey(lang, text);
  if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const first = memoryCache.keys().next().value;
    if (first) memoryCache.delete(first);
  }
  memoryCache.set(key, translated);
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, translated);
  } catch {
    // ignore quota errors
  }
}

export async function translateDynamicBatch(
  texts: string[],
  targetLanguage: AppLanguage,
  context = 'agricultural content',
): Promise<string[]> {
  if (targetLanguage === 'en' || texts.length === 0) {
    return texts;
  }

  const results: string[] = new Array(texts.length);
  const missingIndices: number[] = [];
  const missingTexts: string[] = [];

  for (let i = 0; i < texts.length; i++) {
    const txt = (texts[i] || '').trim();
    if (!txt) {
      results[i] = texts[i] || '';
      continue;
    }
    const cached = readCache(targetLanguage, txt);
    if (cached) {
      results[i] = cached;
    } else {
      missingIndices.push(i);
      missingTexts.push(txt);
    }
  }

  if (missingTexts.length === 0) {
    return results;
  }

  try {
    const res = await fetch('/api/gemini/translate-batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        texts: missingTexts,
        targetLanguage,
        context,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const translatedList: string[] = Array.isArray(data?.translations)
      ? data.translations
      : missingTexts;

    for (let j = 0; j < missingIndices.length; j++) {
      const idx = missingIndices[j];
      const orig = missingTexts[j];
      const tr = (translatedList[j] || '').trim() || orig;
      results[idx] = tr;
      if (tr !== orig) {
        writeCache(targetLanguage, orig, tr);
      }
    }
  } catch {
    for (let j = 0; j < missingIndices.length; j++) {
      results[missingIndices[j]] = missingTexts[j];
    }
  }

  return results;
}

export async function translateDynamicSingle(
  text: string,
  targetLanguage: AppLanguage,
  context = 'agricultural content',
): Promise<string> {
  const trimmed = (text || '').trim();
  if (!trimmed || targetLanguage === 'en') return text;

  const cached = readCache(targetLanguage, trimmed);
  if (cached) return cached;

  const key = hashKey(targetLanguage, trimmed);
  if (inflightRequests.has(key)) {
    return inflightRequests.get(key)!;
  }

  const promise = (async () => {
    try {
      const [translated] = await translateDynamicBatch([trimmed], targetLanguage, context);
      return translated || text;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, promise);
  return promise;
}

/**
 * React hook for translating dynamic user-generated or external text (product descriptions,
 * expert replies, news summaries) on-demand with localStorage caching and Original toggle support.
 */
export function useDynamicTranslation(
  originalText: string | undefined | null,
  options?: { context?: string; enabled?: boolean },
): {
  text: string;
  originalText: string;
  isTranslated: boolean;
  isTranslating: boolean;
  showOriginal: boolean;
  setShowOriginal: (val: boolean) => void;
  toggleOriginal: () => void;
} {
  const { language } = useI18n();
  const safeOriginal = originalText || '';
  const enabled = options?.enabled !== false;
  const context = options?.context || 'agricultural content';

  const [translated, setTranslated] = useState<string>(() => {
    if (!safeOriginal || language === 'en' || !enabled) return safeOriginal;
    return readCache(language, safeOriginal.trim()) || safeOriginal;
  });
  const [isTranslating, setIsTranslating] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);

  useEffect(() => {
    setShowOriginal(false);
    if (!safeOriginal.trim() || language === 'en' || !enabled) {
      setTranslated(safeOriginal);
      setIsTranslating(false);
      return;
    }

    const cached = readCache(language, safeOriginal.trim());
    if (cached) {
      setTranslated(cached);
      setIsTranslating(false);
      return;
    }

    let cancelled = false;
    setIsTranslating(true);
    translateDynamicSingle(safeOriginal, language, context).then((res) => {
      if (!cancelled) {
        setTranslated(res);
        setIsTranslating(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [safeOriginal, language, enabled, context]);

  const isTranslated = language !== 'en' && enabled && translated !== safeOriginal && !showOriginal;

  return {
    text: showOriginal ? safeOriginal : translated,
    originalText: safeOriginal,
    isTranslated,
    isTranslating,
    showOriginal,
    setShowOriginal,
    toggleOriginal: () => setShowOriginal((prev) => !prev),
  };
}
