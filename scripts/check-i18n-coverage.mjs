#!/usr/bin/env node
/**
 * KRISHI RAKSHAK 2.0 — Automated 23-Language i18n Quality Control Checker
 * Verifies:
 *  - Every locale file exists for all 23 supported languages
 *  - Zero missing keys compared to en.ts
 *  - Zero empty / blank values
 *  - Zero accidental English copy-paste leaks (sameAsEn)
 *  - Exact {placeholder} variable preservation across all languages
 *
 * Run with: npx tsx scripts/check-i18n-coverage.mjs
 */

import { LOCALES, LANGUAGE_OPTIONS } from '../artifacts/croplens/src/lib/locales/index.ts';

// Only values that are genuinely identical/universal brand/acronym strings across scripts
const ALLOWED_IDENTICAL_KEYS = new Set([
  'brand.name',
]);

function extractPlaceholders(str) {
  const matches = String(str || '').match(/\{(\w+)\}/g) || [];
  return matches.sort().join(',');
}

const enDict = LOCALES.en;
const enKeys = Object.keys(enDict);
let totalIssues = 0;

console.log(`\nKRISHI RAKSHAK 2.0 — 23-Language i18n Coverage Audit (Base keys: ${enKeys.length})`);
console.log('='.repeat(92));
console.log(
  'Lang'.padEnd(6) +
    'Name'.padEnd(18) +
    'Total'.padEnd(8) +
    'Translated'.padEnd(12) +
    'Missing'.padEnd(9) +
    'Empty'.padEnd(7) +
    'SameAsEn'.padEnd(10) +
    'VarErr'.padEnd(8) +
    'Coverage',
);
console.log('-'.repeat(92));

for (const opt of LANGUAGE_OPTIONS) {
  const code = opt.code;
  const dict = LOCALES[code];
  if (!dict) {
    console.log(`${code.padEnd(6)}${opt.english.padEnd(18)}MISSING LOCALE MODULE`);
    totalIssues++;
    continue;
  }

  if (code === 'en') {
    const emptyEn = enKeys.filter((k) => !String(enDict[k] || '').trim()).length;
    console.log(
      `${code.padEnd(6)}${opt.english.padEnd(18)}${String(enKeys.length).padEnd(8)}${String(enKeys.length - emptyEn).padEnd(12)}${'0'.padEnd(9)}${String(emptyEn).padEnd(7)}${'0'.padEnd(10)}${'0'.padEnd(8)}100.0%`,
    );
    continue;
  }

  let missing = 0;
  let empty = 0;
  let sameAsEn = 0;
  let varErr = 0;
  const sampleSame = [];
  const sampleVarErr = [];

  for (const key of enKeys) {
    const enVal = enDict[key];
    const val = dict[key];
    if (val === undefined) {
      missing++;
      continue;
    }
    const trimmed = String(val).trim();
    if (!trimmed) {
      empty++;
      continue;
    }
    if (!ALLOWED_IDENTICAL_KEYS.has(key) && trimmed === String(enVal).trim() && /[a-zA-Z]{3,}/.test(enVal)) {
      sameAsEn++;
      if (sampleSame.length < 3) sampleSame.push(key);
    }
    if (extractPlaceholders(enVal) !== extractPlaceholders(trimmed)) {
      varErr++;
      if (sampleVarErr.length < 3) sampleVarErr.push(key);
    }
  }

  const translated = enKeys.length - missing - empty - sameAsEn;
  const pct = ((translated / enKeys.length) * 100).toFixed(1) + '%';
  const issues = missing + empty + sameAsEn + varErr;
  totalIssues += issues;

  console.log(
    `${code.padEnd(6)}${opt.english.slice(0, 16).padEnd(18)}${String(Object.keys(dict).length).padEnd(8)}${String(translated).padEnd(12)}${String(missing).padEnd(9)}${String(empty).padEnd(7)}${String(sameAsEn).padEnd(10)}${String(varErr).padEnd(8)}${pct}`,
  );
  if (sampleSame.length > 0 && process.argv.includes('--verbose')) {
    console.log(`   sameAsEn sample: ${sampleSame.join(', ')}`);
  }
  if (sampleVarErr.length > 0 && process.argv.includes('--verbose')) {
    console.log(`   varErr sample: ${sampleVarErr.join(', ')}`);
  }
}

console.log('='.repeat(92));
console.log(`Total issues across all 22 non-English locales: ${totalIssues}\n`);
if (process.argv.includes('--strict') && totalIssues > 0) {
  process.exit(1);
}
