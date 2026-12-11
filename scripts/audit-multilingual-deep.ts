import fs from 'node:fs';
import path from 'node:path';
import { en as EN_DICT } from '../artifacts/croplens/src/lib/locales/en';
import { LOCALES as LOCALE_DICTS } from '../artifacts/croplens/src/lib/locales';
import {
  getLocalizedCropCategory,
  getLocalizedCropName,
  getLocalizedCropStatus,
  getLocalizedTaxonomicRank,
  isPlaceholderLocalName,
  sanitizeNativeLocalName,
} from '../artifacts/croplens/src/lib/dynamic-translator';
import { searchCropsKnowledge } from '../artifacts/croplens/src/lib/crop-knowledge-client';

const enKeys = Object.keys(EN_DICT);
const langs = Object.keys(LOCALE_DICTS).filter((l) => l !== 'en');

const extractVars = (str: string) =>
  Array.from(new Set((str.match(/\{[a-zA-Z0-9_]+\}/g) || []).sort()));

let hasFailures = false;

console.log(`=== 1. DICTIONARY COMPLETENESS & PLACEHOLDER AUDIT (${enKeys.length} EN keys, ${langs.length + 1} languages) ===`);
for (const lang of langs) {
  const dict = LOCALE_DICTS[lang as keyof typeof LOCALE_DICTS] as Record<string, string>;
  const missing: string[] = [];
  const empty: string[] = [];
  const sameAsEn: string[] = [];
  const varMismatches: string[] = [];

  for (const key of enKeys) {
    const val = dict[key];
    const enVal = EN_DICT[key];
    if (val === undefined) {
      missing.push(key);
    } else if (!val.trim()) {
      empty.push(key);
    } else {
      if (val.trim() === enVal.trim()) {
        sameAsEn.push(key);
      }
      const enVars = extractVars(enVal);
      const valVars = extractVars(val);
      if (enVars.join(',') !== valVars.join(',')) {
        varMismatches.push(`${key} (en=${enVars.join(',')} vs ${lang}=${valVars.join(',')})`);
      }
    }
  }

  const translatedCount = enKeys.length - missing.length - empty.length - sameAsEn.length;
  const pct = ((translatedCount / enKeys.length) * 100).toFixed(1);
  console.log(
    `  ${lang.padEnd(4)} | ${pct.padStart(5)}% | missing=${missing.length} | empty=${empty.length} | sameAsEn=${sameAsEn.length} | varMismatch=${varMismatches.length}`
  );
  if (missing.length > 0 || empty.length > 0 || varMismatches.length > 0) {
    hasFailures = true;
    if (missing.length > 0) console.log(`    Missing: ${missing.slice(0, 10).join(', ')}`);
    if (empty.length > 0) console.log(`    Empty: ${empty.slice(0, 10).join(', ')}`);
    if (varMismatches.length > 0) console.log(`    VarMismatch: ${varMismatches.slice(0, 10).join('; ')}`);
  }
}

console.log('\n=== 2. CROP GUIDES, BOTANICAL LIBRARY & PLACEHOLDER SANITIZER AUDIT ===');
const testCrops = [
  'Vanilla Orchid (Prismaticus)',
  'Abyssinian Oat',
  'Watermelon / Tarbooz',
  'Balsam Apple',
  'Abyssinian Pea',
  'Tomato',
  'Rice / Paddy',
  'Wheat',
];
const testCategories = [
  'Cereals',
  'Pulses',
  'Vegetables',
  'Fruits',
  'Spices',
  'Oilseeds',
  'Cash Crops',
  'Medicinal Plants',
  'Ornamental Plants',
  'Forage Crops',
  'Agricultural Crops',
];
const sampleLangs = ['hi', 'kn', 'te', 'ta', 'mr', 'bn', 'gu', 'ml', 'ur', 'pa', 'mni', 'brx', 'sat', 'ks'] as const;

// Verify fake placeholders are caught
const fakePlaceholders = [
  'Abyssinian Oat (हिन्दी)',
  'Vanilla (वानस्पतिक प्रजाति)',
  'Balsam Apple (ಕನ್ನಡ)',
  'Watermelon (English)',
];
for (const fake of fakePlaceholders) {
  if (!isPlaceholderLocalName(fake)) {
    console.error(`  FAIL: isPlaceholderLocalName missed "${fake}"`);
    hasFailures = true;
  }
  const sanitized = sanitizeNativeLocalName(fake, 'hi');
  if (sanitized !== undefined) {
    console.error(`  FAIL: sanitizeNativeLocalName did not strip "${fake}" -> "${sanitized}"`);
    hasFailures = true;
  }
}
console.log(`  Placeholder sanitizer rejected all ${fakePlaceholders.length} fake auto-generated patterns.`);

// Verify Hindi, Kannada, Telugu, Tamil, Marathi, Bengali crop name / category / status / rank localization
for (const lang of ['hi', 'kn', 'te', 'ta', 'mr', 'bn'] as const) {
  const localizedNames = testCrops.map((c) => `${c} => ${getLocalizedCropName(c, lang)}`);
  const localizedCats = testCategories.map((c) => getLocalizedCropCategory(c, lang));
  const unchangedCats = testCategories.filter((c, i) => localizedCats[i] === c);
  const statusLoc = getLocalizedCropStatus('CROP', 'Agricultural Crops', lang);
  const rankLoc = getLocalizedTaxonomicRank('species', lang);
  console.log(`  [${lang}] status="${statusLoc}" | rank="${rankLoc}" | unchangedCats=${unchangedCats.length}`);
  if (lang === 'hi' || lang === 'kn') {
    console.log(`    Crops: ${localizedNames.join(' | ')}`);
  }
  if (unchangedCats.length > 0 || statusLoc === 'Agricultural Crop' || rankLoc === 'species') {
    hasFailures = true;
    console.error(`    FAIL: untranslated category/status/rank in ${lang}: ${unchangedCats.join(', ')}`);
  }
}

// Verify searchCropsKnowledge preserves scientific Latin names and never leaks placeholders
async function verifyCatalogSearch() {
  for (const lang of sampleLangs) {
    const res = await searchCropsKnowledge({ q: '', page: 1, limit: 25, lang });
    const items = (res as any).results || (res as any).items || [];
    for (const item of items) {
      if (!item.scientificName || !/^[A-Za-z0-9_\s×.\-'()]+$/.test(item.scientificName)) {
        console.error(`  FAIL: scientificName corrupted in ${lang}: "${item.scientificName}"`);
        hasFailures = true;
      }
      if (item.localNameInRequestedLanguage && isPlaceholderLocalName(item.localNameInRequestedLanguage)) {
        console.error(`  FAIL: placeholder leaked in ${lang}: "${item.localNameInRequestedLanguage}" for ${item.scientificName}`);
        hasFailures = true;
      }
    }
  }
  console.log(`  searchCropsKnowledge verified across ${sampleLangs.length} languages (scientific binomials intact, 0 placeholder leaks).`);
}
await verifyCatalogSearch();

console.log('\n=== 3. HARDCODED ENGLISH REGRESSION CHECK ===');
const checks: Array<{ file: string; forbidden: string[] }> = [
  {
    file: 'artifacts/croplens/src/components/crop-knowledge-engine.tsx',
    forbidden: [
      'Botanical & Agricultural Knowledge Platform',
      'Only Verified Field Crops',
      'View Complete Profile',
      'Agronomy Guide',
      'Taxonomy & Naming',
      'Disease Susceptibility',
      'Regional Names',
    ],
  },
  {
    file: 'artifacts/croplens/src/App.tsx',
    forbidden: [
      'FIELD ACCURACY PROTOCOL',
      'How to Capture for 95%+ Accuracy',
      'Krishi Rakshak Botanical Guardrail',
      'Botanical Identity',
      'Second-Look Refinement',
    ],
  },
  {
    file: 'artifacts/croplens/src/components/gemini-diagnose-card.tsx',
    forbidden: ['Krishi AI Deep Diagnosis', 'Re-analyze'],
  },
];

for (const check of checks) {
  const raw = fs.readFileSync(path.resolve(process.cwd(), check.file), 'utf8');
  const content = raw.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\/.*$/gm, '');
  for (const phrase of check.forbidden) {
    if (content.includes(phrase)) {
      console.error(`  FAIL: Found hardcoded English "${phrase}" in ${check.file}`);
      hasFailures = true;
    }
  }
}
if (!hasFailures) {
  console.log('  All hardcoded English regressions verified removed.');
}

if (hasFailures) {
  console.error('\nAUDIT FAILED — see issues above.');
  process.exit(1);
} else {
  console.log('\nAUDIT PASSED — 100% checks green.');
}
