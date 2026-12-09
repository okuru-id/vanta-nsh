import { signal } from "nsh";
import { Vpn } from "vanta-native";
import en from "./locales/en.json";
import id from "./locales/id.json";

export type Lang = "id" | "en";

const locale = signal<Lang>("en");
const translations = { en, id };

const LOCALE_KEY = "ui.locale";
const LOCK_SCREEN_LOCALE_KEY = "vanta-lang";

export function getLocale(): Lang {
  return locale();
}

export function setLocale(lang: Lang): void {
  Vpn.kvSet(LOCALE_KEY, lang);
  // The database keeps this key available while it is locked and after a reset.
  Vpn.kvSet(LOCK_SCREEN_LOCALE_KEY, lang);
  applyLocale(lang);
}

function applyLocale(lang: Lang): void {
  Vpn.setLocale(lang);
  locale.set(lang);
}

export function loadLocale(): void {
  const saved = (Vpn.kvLoad(LOCALE_KEY) as Record<string, string>)[LOCALE_KEY];
  const fallback = () => (Vpn.kvLoad(LOCK_SCREEN_LOCALE_KEY) as Record<string, string>)[LOCK_SCREEN_LOCALE_KEY];
  const lang = saved === "id" || saved === "en" ? saved : fallback();
  applyLocale(lang === "id" ? "id" : "en");
}

export function t(key: string, params?: Record<string, string | number>): string {
  const currentLang = locale();
  const dict = translations[currentLang];
  const pick = (d: Record<string, string>) => (Object.hasOwn(d, key) ? d[key] : undefined);
  let text = pick(dict) ?? pick(en) ?? key;

  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      text = text.replaceAll(`{${k}}`, String(v));
    });
  }

  return text;
}

