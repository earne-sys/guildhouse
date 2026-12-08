/**
 * Translations. English is complete; add pl.json or tr.json with the same
 * keys and list them in RESOURCES (GDD ch. 28 plans English, Polish, Turkish).
 * Game text is looked up by id (items.<id>.name, words.<id>, …), so the
 * server never sends display text.
 */
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './en.json';

const RESOURCES = {
  en: { translation: en },
} as const;

type Language = keyof typeof RESOURCES;

function deviceLanguage(): Language {
  try {
    for (const locale of getLocales()) {
      const code = locale.languageCode as Language | null;
      if (code && code in RESOURCES) return code;
    }
  } catch {
    // getLocales can be unavailable during static rendering; fall back to English.
  }
  return 'en';
}

void i18n.use(initReactI18next).init({
  resources: RESOURCES,
  lng: deviceLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
