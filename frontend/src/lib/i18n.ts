import bn from "./i18n/bn.json";
import en from "./i18n/en.json";
import gu from "./i18n/gu.json";
import hi from "./i18n/hi.json";
import kn from "./i18n/kn.json";
import ml from "./i18n/ml.json";
import mr from "./i18n/mr.json";
import ta from "./i18n/ta.json";
import te from "./i18n/te.json";
import type { SupportedLanguage } from "./types";

/** Every supported language, in switcher order: code, native name, English name. */
export const LANGUAGE_OPTIONS: { code: SupportedLanguage; native: string; english: string }[] = [
  { code: "en", native: "English", english: "English" },
  { code: "hi", native: "हिन्दी", english: "Hindi" },
  { code: "te", native: "తెలుగు", english: "Telugu" },
  { code: "ta", native: "தமிழ்", english: "Tamil" },
  { code: "kn", native: "ಕನ್ನಡ", english: "Kannada" },
  { code: "ml", native: "മലയാളം", english: "Malayalam" },
  { code: "mr", native: "मराठी", english: "Marathi" },
  { code: "bn", native: "বাংলা", english: "Bengali" },
  { code: "gu", native: "ગુજરાતી", english: "Gujarati" },
];

/** Return the native display name for a language code, falling back to the code itself. */
export function languageLabel(code: string): string {
  return LANGUAGE_OPTIONS.find((o) => o.code === code)?.native ?? code;
}

export type TranslationKey = keyof typeof en;
type TranslationDict = Partial<Record<TranslationKey, string>>;

/** Per-language UI dictionaries loaded from static JSON modules under src/lib/i18n/. */
export const TRANSLATIONS: Record<SupportedLanguage, TranslationDict> = {
  en,
  hi,
  te,
  ta,
  kn,
  ml,
  mr,
  bn,
  gu,
};

/** Look up a localized UI string with English fallback and `{param}` interpolation. */
export function translate(
  lang: SupportedLanguage,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  const dict = TRANSLATIONS[lang] ?? en;
  let value: string = dict[key] ?? en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      value = value.replaceAll(`{${k}}`, String(v));
    }
  }
  return value;
}

/** Resolve API base URL (empty for same-origin static export, :8000 for local next dev). */
export function getApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_BASE) {
    return process.env.NEXT_PUBLIC_API_BASE.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined" && window.location.port === "3000") {
    return "http://127.0.0.1:8000";
  }
  return "";
}
