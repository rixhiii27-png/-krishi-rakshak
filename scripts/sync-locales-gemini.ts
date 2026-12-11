#!/usr/bin/env npx tsx
/**
 * Completes all missing and untranslated (sameAsEn) static dictionary keys across
 * all 22 non-English Indian scheduled languages.
 *
 * Uses GEMINI_API_KEY directly if present in the shell environment, OR calls the
 * local server's authenticated POST http://localhost:3000/api/gemini/translate-batch
 * endpoint (keeping server-side credentials strictly server-side).
 */

import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { LOCALES, LANGUAGE_OPTIONS } from '../artifacts/croplens/src/lib/locales/index.ts';
import { SUPPORTED_LANGUAGES_23 } from '../server/language-utils.ts';

const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const LOCAL_PORT = process.env.PORT || '8080';
const LOCAL_API_URL = process.env.LOCAL_TRANSLATE_API || `http://127.0.0.1:${LOCAL_PORT}/api/gemini/translate-batch`;
const MODELS = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen', 'gemini-flash-latest'];
const LOCALES_DIR = path.resolve(process.cwd(), 'artifacts/croplens/src/lib/locales');
const ALLOWED_IDENTICAL = new Set(['brand.name']);

function extractVars(str: string): string[] {
  return (String(str || '').match(/\{(\w+)\}/g) || []).sort();
}

function sameVars(a: string, b: string): boolean {
  return extractVars(a).join(',') === extractVars(b).join(',');
}

async function translateBatchViaApi(
  langCode: string,
  entries: Array<{ k: string; v: string }>,
): Promise<Record<string, string>> {
  const texts = entries.map((e) => e.v);
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(LOCAL_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          texts,
          targetLanguage: langCode,
          context:
            'UI buttons, navigation labels, headings, and farmer-friendly short messages for KRISHI RAKSHAK 2.0 agricultural app. Preserve {placeholder} tokens like {count}, {name}, {days}, {years}, {hours}, {query}, {language} verbatim.',
        }),
      });
      const rawText = await res.text();
      if (!res.ok || rawText.trim().startsWith('<')) {
        console.warn(`[${langCode}] Local API HTTP ${res.status} / non-JSON (attempt ${attempt})`);
        if (attempt < 5) {
          await new Promise((r) => setTimeout(r, 2000 * attempt));
          continue;
        }
        return {};
      }
      const data = JSON.parse(rawText) as { translations?: string[] };
      const out: Record<string, string> = {};
      let changedCount = 0;
      if (Array.isArray(data.translations)) {
        entries.forEach((e, idx) => {
          const tr = String(data.translations![idx] || '').trim();
          if (tr) {
            out[e.k] = tr;
            if (tr !== e.v.trim()) changedCount++;
          }
        });
      }
      // If Gemini returned rate-limited fallback (almost everything identical to English), back off and retry
      if (entries.length >= 4 && changedCount < Math.ceil(entries.length * 0.4) && attempt < 5) {
        console.warn(`[${langCode}] Low translation yield (${changedCount}/${entries.length}), backing off (attempt ${attempt})...`);
        await new Promise((r) => setTimeout(r, 3000 * attempt));
        continue;
      }
      return out;
    } catch (err: any) {
      console.warn(`[${langCode}] Local API batch failed (attempt ${attempt}):`, err?.message?.slice(0, 120));
      if (attempt < 5) {
        await new Promise((r) => setTimeout(r, 2000 * attempt));
        continue;
      }
      return {};
    }
  }
  return {};
}

async function translateBatch(
  langCode: string,
  entries: Array<{ k: string; v: string }>,
): Promise<Record<string, string>> {
  if (!ai) {
    return translateBatchViaApi(langCode, entries);
  }

  const meta = SUPPORTED_LANGUAGES_23[langCode];
  const prompt = `Translate this JSON map of UI labels for the Indian agricultural app "KRISHI RAKSHAK 2.0" from English into ${meta.displayLabel}.

MANDATORY RULES:
1. ${meta.scriptDirective}
2. Translate EVERY single value into natural, concise, farmer-friendly ${meta.englishName} in its native script. NEVER leave English words untranslated except official acronyms (NDVI, EVI, NDWI, NDMI, PM-KISAN, PMFBY, KCC, APMC, e-NAM, AGMARKNET, KVK, ICAR, IMD, GPS, AI, COD, ₹).
3. PRESERVE ALL {placeholder} tokens EXACTLY as written in English (e.g. {count}, {name}, {days}, {years}, {hours}, {query}, {language}). Do NOT translate inside curly braces {}.
4. Keep UI button labels and nav titles short and clean so they fit nicely on mobile screens.
5. Return ONLY a valid JSON object mapping each exact key to its translated string. No markdown code fences.

INPUT JSON:
${JSON.stringify(Object.fromEntries(entries.map((e) => [e.k, e.v])), null, 2)}`;

  for (const model of MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.15,
        },
      });
      const raw = (response.text || '').replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(raw) as Record<string, string>;
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    } catch (err: any) {
      console.warn(`[${langCode}] model ${model} batch failed:`, err?.message?.slice(0, 120));
    }
  }
  return {};
}

function serializeLocaleFile(langCode: string, enKeys: string[], dict: Record<string, string>): string {
  const lines = [
    `import type { TranslationDictionary } from './types';`,
    ``,
    `export const ${langCode}: TranslationDictionary = {`,
  ];
  for (const key of enKeys) {
    const val = dict[key] ?? '';
    lines.push(`  '${key}': ${JSON.stringify(val)},`);
  }
  lines.push(`};`);
  lines.push(``);
  return lines.join('\n');
}

async function processLanguage(
  langCode: string,
  enDict: Record<string, string>,
  enKeys: string[],
): Promise<{ langCode: string; outPath: string; content: string } | null> {
  const existing = { ...(LOCALES[langCode as keyof typeof LOCALES] || {}) } as Record<string, string>;
  const todo: Array<{ k: string; v: string }> = [];

  for (const k of enKeys) {
    const enVal = enDict[k];
    const curVal = existing[k];
    const trimmed = String(curVal || '').trim();
    const needsWork =
      !trimmed ||
      (!ALLOWED_IDENTICAL.has(k) && trimmed === String(enVal).trim() && /[a-zA-Z]{3,}/.test(enVal)) ||
      !sameVars(enVal, trimmed);

    if (needsWork) {
      todo.push({ k, v: enVal });
    }
  }

  if (todo.length === 0) {
    console.log(`[${langCode}] Already 100% complete!`);
    return null;
  }

  console.log(`[${langCode}] Translating ${todo.length} keys (${ai ? 'direct' : 'local-api'})...`);
  const CHUNK_SIZE = ai ? 75 : 40;
  for (let i = 0; i < todo.length; i += CHUNK_SIZE) {
    const chunk = todo.slice(i, i + CHUNK_SIZE);
    const translated = await translateBatch(langCode, chunk);
    for (const item of chunk) {
      const candidate = String(translated[item.k] || '').trim();
      if (candidate && sameVars(item.v, candidate)) {
        existing[item.k] = candidate;
      } else if (candidate) {
        let fixed = candidate;
        for (const v of extractVars(item.v)) {
          if (!fixed.includes(v)) fixed = `${fixed} ${v}`;
        }
        if (sameVars(item.v, fixed)) {
          existing[item.k] = fixed;
        }
      }
      if (!existing[item.k]) {
        existing[item.k] = item.v;
      }
    }
    if (!ai) {
      await new Promise((r) => setTimeout(r, 350));
    }
  }

  // Second pass for any stragglers that still equal English
  const stragglers = todo.filter((item) => {
    const cur = String(existing[item.k] || '').trim();
    return !ALLOWED_IDENTICAL.has(item.k) && cur === String(item.v).trim() && /[a-zA-Z]{3,}/.test(item.v);
  });
  if (stragglers.length > 0 && stragglers.length <= 160) {
    console.log(`[${langCode}] Retrying ${stragglers.length} untranslated stragglers...`);
    for (let i = 0; i < stragglers.length; i += CHUNK_SIZE) {
      const chunk = stragglers.slice(i, i + CHUNK_SIZE);
      const retryRes = await translateBatch(langCode, chunk);
      for (const item of chunk) {
        const candidate = String(retryRes[item.k] || '').trim();
        if (candidate && candidate !== item.v && sameVars(item.v, candidate)) {
          existing[item.k] = candidate;
        }
      }
      if (!ai) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }

  const outPath = path.join(LOCALES_DIR, `${langCode}.ts`);
  const content = serializeLocaleFile(langCode, enKeys, existing);
  console.log(`[${langCode}] Ready in memory (${todo.length} keys processed)`);
  return { langCode, outPath, content };
}

async function main() {
  const enDict = LOCALES.en;
  const enKeys = Object.keys(enDict);
  const filterArg = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const targetLangs = LANGUAGE_OPTIONS.map((o) => o.code).filter(
    (c) => c !== 'en' && (filterArg.length === 0 || filterArg.includes(c)),
  );

  const pendingWrites: Array<{ langCode: string; outPath: string; content: string }> = [];
  const CONCURRENCY = 2;
  for (let i = 0; i < targetLangs.length; i += CONCURRENCY) {
    const batch = targetLangs.slice(i, i + CONCURRENCY);
    const results = await Promise.all(batch.map((code) => processLanguage(code, enDict, enKeys)));
    for (const r of results) {
      if (r) pendingWrites.push(r);
    }
  }

  for (const item of pendingWrites) {
    fs.writeFileSync(item.outPath, item.content, 'utf8');
    console.log(`[${item.langCode}] Saved ${item.outPath}`);
  }

  console.log('Done syncing all requested languages!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
