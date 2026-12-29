import { createContext, useContext } from 'react';

export const languages = { en: 'English', hinglish: 'Hinglish', hi: 'हिन्दी' };
export type Language = keyof typeof languages;
export type ReadingSize = 'normal' | 'large' | 'extra';
export type Translate = (english: string, roman: string, hindi: string) => string;
export const translate =
  (lang: Language): Translate =>
  (en, hinglish, hi) =>
    ({ en, hinglish, hi })[lang] || en;
export const LanguageContext = createContext<{
  lang: Language;
  size: ReadingSize;
  t: Translate;
  setLang: (v: Language) => void;
  setSize: (v: ReadingSize) => void;
}>({ lang: 'en', size: 'normal', t: translate('en'), setLang: () => {}, setSize: () => {} });
export const useLanguage = () => useContext(LanguageContext);

// Older screens can add Hinglish independently while keeping the existing fallback for Hindi.
export function useHinglish() {
  const { lang } = useLanguage();
  return lang === 'hinglish' ? romanCopy : englishCopy;
}
const romanCopy = (_english: string, roman: string) => roman;
const englishCopy = (english: string, _roman: string) => english;
