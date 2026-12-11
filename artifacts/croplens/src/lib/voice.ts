import { LANGUAGE_OPTIONS, type AppLanguage } from './locales/types';

export interface VoiceSupport {
  recognitionAvailable: boolean;
  nativeRecognitionSupported: boolean;
  synthesisAvailable: boolean;
  nativeVoiceFound: boolean;
  matchedVoiceName?: string;
  recognitionBcp47: string;
  synthesisBcp47: string;
}

export function getLanguageMetadata(code: AppLanguage) {
  return LANGUAGE_OPTIONS.find((opt) => opt.code === code) || LANGUAGE_OPTIONS[0];
}

export function getBcp47ForLanguage(code: AppLanguage): string {
  const meta = getLanguageMetadata(code);
  return meta.bcp47 || 'en-IN';
}

// Direct BCP-47 speech recognition codes supported natively by Chromium/Android Web Speech API
const NATIVE_STT_LANGUAGES = new Set<AppLanguage>([
  'en', 'hi', 'bn', 'te', 'mr', 'ta', 'ur', 'gu', 'kn', 'ml', 'pa', 'ne',
]);

// Language fallbacks for browsers that do not expose dedicated Web Speech API tags for smaller scheduled languages
export const SPEECH_RECOGNITION_LANG_MAP: Record<AppLanguage, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  bn: 'bn-IN',
  te: 'te-IN',
  mr: 'mr-IN',
  ta: 'ta-IN',
  ur: 'ur-IN',
  gu: 'gu-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  or: 'or-IN',
  pa: 'pa-IN',
  as: 'as-IN',
  mai: 'hi-IN',
  sa: 'sa-IN',
  kok: 'mr-IN',
  ne: 'ne-NP',
  sd: 'ur-IN',
  doi: 'hi-IN',
  mni: 'bn-IN',
  brx: 'hi-IN',
  sat: 'hi-IN',
  ks: 'ur-IN',
};

export function subscribeVoicesChanged(callback: () => void): () => void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return () => {};
  }
  // Trigger initial voice list hydration in Chromium/Safari
  window.speechSynthesis.getVoices();
  const handler = () => callback();
  window.speechSynthesis.addEventListener?.('voiceschanged', handler);
  return () => {
    window.speechSynthesis.removeEventListener?.('voiceschanged', handler);
  };
}

export function checkVoiceSupport(code: AppLanguage): VoiceSupport {
  const recognitionAvailable =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  const synthesisAvailable = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const synthesisBcp47 = getBcp47ForLanguage(code);
  const recognitionBcp47 = SPEECH_RECOGNITION_LANG_MAP[code] || synthesisBcp47;

  let matchedVoiceName: string | undefined;
  let nativeVoiceFound = false;

  if (synthesisAvailable) {
    const langPrefix = synthesisBcp47.split('-')[0].toLowerCase();
    const voices = window.speechSynthesis.getVoices();
    const found = voices.find(
      (v) =>
        v.lang.toLowerCase() === synthesisBcp47.toLowerCase() ||
        v.lang.toLowerCase().split('-')[0] === langPrefix,
    );
    if (found) {
      matchedVoiceName = found.name;
      nativeVoiceFound = true;
    }
  }

  return {
    recognitionAvailable,
    nativeRecognitionSupported: recognitionAvailable && NATIVE_STT_LANGUAGES.has(code),
    synthesisAvailable,
    nativeVoiceFound,
    matchedVoiceName,
    recognitionBcp47,
    synthesisBcp47,
  };
}

// Clean markdown, brackets, and emojis for natural human speech
export function sanitizeTextForSpeech(text: string): string {
  if (!text) return '';
  return text
    .replace(/[*_~`#]+/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[\u{1F300}-\u{1F9FF}]/gu, '')
    .replace(/[\u{2600}-\u{26FF}]/gu, '')
    .replace(/[\u{2700}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function speakText(
  text: string,
  code: AppLanguage,
  options?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (err: any) => void;
    onUnsupportedVoice?: () => void;
    rate?: number;
    pitch?: number;
  },
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options?.onUnsupportedVoice?.();
    return false;
  }

  window.speechSynthesis.cancel();

  const cleanText = sanitizeTextForSpeech(text);
  if (!cleanText) return false;

  const utterance = new SpeechSynthesisUtterance(cleanText);
  const bcp47 = getBcp47ForLanguage(code);
  utterance.lang = bcp47;
  utterance.rate = options?.rate ?? 0.95;
  utterance.pitch = options?.pitch ?? 1.0;

  const voices = window.speechSynthesis.getVoices();
  const langPrefix = bcp47.split('-')[0].toLowerCase();

  const exactVoice = voices.find((v) => v.lang.toLowerCase() === bcp47.toLowerCase());
  const prefixVoice = voices.find((v) => v.lang.toLowerCase().split('-')[0] === langPrefix);
  // Only allow Hindi Devanagari fallback for Devanagari sibling languages if no direct voice installed
  const isDevanagariSibling = ['mai', 'sa', 'kok', 'ne', 'doi', 'brx'].includes(code);
  const devanagariFallback = isDevanagariSibling
    ? voices.find((v) => v.lang.toLowerCase().startsWith('hi'))
    : undefined;

  if (exactVoice) {
    utterance.voice = exactVoice;
  } else if (prefixVoice) {
    utterance.voice = prefixVoice;
  } else if (devanagariFallback) {
    utterance.voice = devanagariFallback;
  } else if (voices.length > 0 && code !== 'en') {
    // Let the caller know no native voice exists on this device (still set lang cleanly for OS engine)
    options?.onUnsupportedVoice?.();
  }

  if (options?.onStart) utterance.onstart = options.onStart;
  if (options?.onEnd) utterance.onend = options.onEnd;
  if (options?.onError) utterance.onerror = options.onError;

  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function createSpeechRecognizer(
  code: AppLanguage,
  callbacks: {
    onStart?: () => void;
    onInterimResult?: (interim: string) => void;
    onResult?: (finalText: string) => void;
    onError?: (error: any) => void;
    onEnd?: () => void;
  },
) {
  if (typeof window === 'undefined') return null;

  const SpeechRecognition =
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

  if (!SpeechRecognition) return null;

  const recognition = new SpeechRecognition();
  const bcp47 = SPEECH_RECOGNITION_LANG_MAP[code] || getBcp47ForLanguage(code);
  recognition.lang = bcp47;
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  if (callbacks.onStart) recognition.onstart = callbacks.onStart;
  if (callbacks.onEnd) recognition.onend = callbacks.onEnd;
  if (callbacks.onError) recognition.onerror = callbacks.onError;

  recognition.onresult = (event: any) => {
    let interim = '';
    let finalTranscript = '';

    for (let i = event.resultIndex; i < event.results.length; ++i) {
      const item = event.results[i];
      if (item.isFinal) {
        finalTranscript += item[0].transcript;
      } else {
        interim += item[0].transcript;
      }
    }

    if (interim && callbacks.onInterimResult) {
      callbacks.onInterimResult(interim);
    }
    if (finalTranscript && callbacks.onResult) {
      callbacks.onResult(finalTranscript);
    }
  };

  return recognition;
}
