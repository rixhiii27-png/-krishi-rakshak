/**
 * Shared 23-Language Directive & Localization Utilities for KRISHI RAKSHAK 2.0 Backend AI Services.
 * Guarantees consistent language enforcement across Gemini Chat, CropLens, Price Assistant,
 * Satellite AI, Agriculture News AI, Ask an Expert AI, and Dynamic Translation.
 */

export interface BackendLanguageMeta {
  code: string;
  englishName: string;
  nativeName: string;
  displayLabel: string;
  scriptDirective: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES_23: Record<string, BackendLanguageMeta> = {
  en: {
    code: 'en',
    englishName: 'English',
    nativeName: 'English',
    displayLabel: 'English',
    scriptDirective: 'Respond in clear, practical, farmer-friendly English.',
    dir: 'ltr',
  },
  hi: {
    code: 'hi',
    englishName: 'Hindi',
    nativeName: 'हिन्दी',
    displayLabel: 'Hindi (हिन्दी)',
    scriptDirective: 'Write exclusively in Hindi (हिन्दी) using standard Devanagari script and simple rural farming vocabulary.',
    dir: 'ltr',
  },
  bn: {
    code: 'bn',
    englishName: 'Bengali',
    nativeName: 'বাংলা',
    displayLabel: 'Bengali (বাংলা)',
    scriptDirective: 'Write exclusively in Bengali (বাংলা) using Bengali script and natural farmer-friendly agricultural vocabulary.',
    dir: 'ltr',
  },
  te: {
    code: 'te',
    englishName: 'Telugu',
    nativeName: 'తెలుగు',
    displayLabel: 'Telugu (తెలుగు)',
    scriptDirective: 'Write exclusively in Telugu (తెలుగు) using Telugu script and practical rural agricultural terms.',
    dir: 'ltr',
  },
  mr: {
    code: 'mr',
    englishName: 'Marathi',
    nativeName: 'मराठी',
    displayLabel: 'Marathi (मराठी)',
    scriptDirective: 'Write exclusively in Marathi (मराठी) using Devanagari script and local Maharashtra farming terminology.',
    dir: 'ltr',
  },
  ta: {
    code: 'ta',
    englishName: 'Tamil',
    nativeName: 'தமிழ்',
    displayLabel: 'Tamil (தமிழ்)',
    scriptDirective: 'Write exclusively in Tamil (தமிழ்) using Tamil script and authentic Tamil farming vocabulary.',
    dir: 'ltr',
  },
  ur: {
    code: 'ur',
    englishName: 'Urdu',
    nativeName: 'اردو',
    displayLabel: 'Urdu (اردو)',
    scriptDirective: 'Write exclusively in Urdu (اردو) using Perso-Arabic Nastaliq script and clear agricultural vocabulary.',
    dir: 'rtl',
  },
  gu: {
    code: 'gu',
    englishName: 'Gujarati',
    nativeName: 'ગુજરાતી',
    displayLabel: 'Gujarati (ગુજરાતી)',
    scriptDirective: 'Write exclusively in Gujarati (ગુજરાતી) using Gujarati script and practical farmer-friendly words.',
    dir: 'ltr',
  },
  kn: {
    code: 'kn',
    englishName: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    displayLabel: 'Kannada (ಕನ್ನಡ)',
    scriptDirective: 'Write exclusively in Kannada (ಕನ್ನಡ) using Kannada script and clear, natural Karnataka farming vocabulary.',
    dir: 'ltr',
  },
  ml: {
    code: 'ml',
    englishName: 'Malayalam',
    nativeName: 'മലയാളം',
    displayLabel: 'Malayalam (മലയാളം)',
    scriptDirective: 'Write exclusively in Malayalam (മലയാളം) using Malayalam script and authentic Kerala agricultural terms.',
    dir: 'ltr',
  },
  or: {
    code: 'or',
    englishName: 'Odia',
    nativeName: 'ଓଡ଼ିଆ',
    displayLabel: 'Odia (ଓଡ଼ିଆ)',
    scriptDirective: 'Write exclusively in Odia (ଓଡ଼ିଆ) using Odia script and practical rural agricultural vocabulary.',
    dir: 'ltr',
  },
  pa: {
    code: 'pa',
    englishName: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    displayLabel: 'Punjabi (ਪੰਜਾਬੀ)',
    scriptDirective: 'Write exclusively in Punjabi (ਪੰਜਾਬੀ) using Gurmukhi script and authentic Punjab farming vocabulary.',
    dir: 'ltr',
  },
  as: {
    code: 'as',
    englishName: 'Assamese',
    nativeName: 'অসমীয়া',
    displayLabel: 'Assamese (অসমীয়া)',
    scriptDirective: 'Write exclusively in Assamese (অসমীয়া) using Assamese script and local agricultural terminology.',
    dir: 'ltr',
  },
  mai: {
    code: 'mai',
    englishName: 'Maithili',
    nativeName: 'मैथिली',
    displayLabel: 'Maithili (मैथिली)',
    scriptDirective: 'Write exclusively in Maithili (मैथिली) using Devanagari script and natural Mithila farming vocabulary.',
    dir: 'ltr',
  },
  sa: {
    code: 'sa',
    englishName: 'Sanskrit',
    nativeName: 'संस्कृतम्',
    displayLabel: 'Sanskrit (संस्कृतम्)',
    scriptDirective: 'Write exclusively in lucid, accessible Sanskrit (संस्कृतम्) using Devanagari script.',
    dir: 'ltr',
  },
  kok: {
    code: 'kok',
    englishName: 'Konkani',
    nativeName: 'कोंकणी',
    displayLabel: 'Konkani (कोंकणी)',
    scriptDirective: 'Write exclusively in Konkani (कोंकणी) using Devanagari script and local coastal farming terms.',
    dir: 'ltr',
  },
  ne: {
    code: 'ne',
    englishName: 'Nepali',
    nativeName: 'नेपाली',
    displayLabel: 'Nepali (नेपाली)',
    scriptDirective: 'Write exclusively in Nepali (नेपाली) using Devanagari script and standard agricultural terminology.',
    dir: 'ltr',
  },
  sd: {
    code: 'sd',
    englishName: 'Sindhi',
    nativeName: 'سنڌي',
    displayLabel: 'Sindhi (سنڌي)',
    scriptDirective: 'Write exclusively in Sindhi (سنڌي) using Perso-Arabic Sindhi script and clear farming terminology.',
    dir: 'rtl',
  },
  doi: {
    code: 'doi',
    englishName: 'Dogri',
    nativeName: 'डोगरी',
    displayLabel: 'Dogri (डोगरी)',
    scriptDirective: 'Write exclusively in Dogri (डोगरी) using Devanagari script and local Jammu farming terminology.',
    dir: 'ltr',
  },
  mni: {
    code: 'mni',
    englishName: 'Manipuri (Meitei)',
    nativeName: 'মৈতৈলোন',
    displayLabel: 'Manipuri / Meitei (মৈতৈলোন)',
    scriptDirective: 'Write exclusively in Manipuri / Meitei (মৈতৈলোন) using Bengali-Assamese or Meitei script with clear farming vocabulary.',
    dir: 'ltr',
  },
  brx: {
    code: 'brx',
    englishName: 'Bodo',
    nativeName: "बर'",
    displayLabel: "Bodo (बर')",
    scriptDirective: "Write exclusively in Bodo (बर') using Devanagari script and authentic agricultural vocabulary.",
    dir: 'ltr',
  },
  sat: {
    code: 'sat',
    englishName: 'Santali',
    nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ',
    displayLabel: 'Santali (ᱥᱟᱱᱛᱟᱲᱤ)',
    scriptDirective: 'Write exclusively in Santali (ᱥᱟᱱᱛᱟᱲᱤ) using Ol Chiki script with clear rural agricultural vocabulary.',
    dir: 'ltr',
  },
  ks: {
    code: 'ks',
    englishName: 'Kashmiri',
    nativeName: 'کٲشُر',
    displayLabel: 'Kashmiri (کٲشُر)',
    scriptDirective: 'Write exclusively in Kashmiri (کٲشُر) using Perso-Arabic Kashmiri script and clear farming vocabulary.',
    dir: 'rtl',
  },
};

export function normalizeLanguageCode(code?: string): string {
  const cleaned = (code || 'en').trim().toLowerCase().split(/[-_]/)[0];
  return SUPPORTED_LANGUAGES_23[cleaned] ? cleaned : 'en';
}

export function getBackendLanguageMeta(code?: string): BackendLanguageMeta {
  return SUPPORTED_LANGUAGES_23[normalizeLanguageCode(code)] || SUPPORTED_LANGUAGES_23.en;
}

/**
 * Generates an unambiguous, strict multilingual output instruction that prevents
 * partial English leakage in Gemini prose AND structured JSON responses.
 */
export function buildStrictMultilingualInstruction(code?: string, domain = 'agricultural advisory'): string {
  const meta = getBackendLanguageMeta(code);
  if (meta.code === 'en') {
    return `LANGUAGE DIRECTIVE: Respond in clear, concise, practical English appropriate for farmers (${domain}).`;
  }

  return `STRICT MANDATORY LANGUAGE DIRECTIVE (${meta.displayLabel}):
1. You MUST write 100% of your user-facing response in ${meta.displayLabel}. ${meta.scriptDirective}
2. DO NOT mix English sentences, English bullet headers, English explanations, or English fallback phrases into the ${meta.englishName} output, even if the user prompt or retrieved reference records contain English text.
3. If returning structured JSON, keep JSON property keys in English as specified by the schema, and write EVERY user-facing string value (titles, summaries, symptoms, steps, warnings, tips, recommendations, explanations) strictly in ${meta.displayLabel}.
4. Preserve ONLY these exact tokens verbatim when necessary: scientific Latin binomial names (e.g. Oryza sativa, Solanum lycopersicum), exact numbers and currency/metric units (₹, °C, %, kg, quintal, acre, hectare, mm, NDVI, EVI, NDWI, NDMI), chemical active ingredients (e.g. Mancozeb, Imidacloprid, NPK), URLs, and official scheme acronyms (PM-KISAN, PMFBY, KCC, e-NAM, APMC, ICAR, IMD, KVK).
5. Even if previous conversation turns were in another language, your current reply MUST be strictly in ${meta.displayLabel}.`;
}
