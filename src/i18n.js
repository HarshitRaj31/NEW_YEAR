import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import hi from './locales/hi.json';
import bn from './locales/bn.json';
import mr from './locales/mr.json';
import gu from './locales/gu.json';
import ta from './locales/ta.json';
import te from './locales/te.json';
import kn from './locales/kn.json';
import ml from './locales/ml.json';
import pa from './locales/pa.json';
import or from './locales/or.json';
import as from './locales/as.json';
import ur from './locales/ur.json';
import ne from './locales/ne.json';
import es from './locales/es.json';
import fr from './locales/fr.json';
import de from './locales/de.json';
import pt from './locales/pt.json';
import it from './locales/it.json';
import ar from './locales/ar.json';
import ru from './locales/ru.json';
import zh from './locales/zh.json';
import ja from './locales/ja.json';
import ko from './locales/ko.json';
import id from './locales/id.json';

const ALL = [
  en, hi, bn, mr, gu, ta, te, kn, ml, pa, or, as, ur, ne,
  es, fr, de, pt, it, ar, ru, zh, ja, ko, id,
];

export const LANGUAGES = ALL.map((loc) => ({
  code: loc.meta.code,
  nativeName: loc.meta.nativeName,
  englishName: loc.meta.englishName,
  dir: loc.meta.dir,
}));

export const RTL_LANGS = new Set(['ar', 'ur']);
export const SESSION_LANG_KEY = 'hny2027_session_lang';

const resources = ALL.reduce((acc, loc) => {
  acc[loc.meta.code] = { translation: loc };
  return acc;
}, {});

function getInitialLang() {
  try {
    const saved = window.sessionStorage.getItem(SESSION_LANG_KEY);
    if (saved && resources[saved]) return saved;
  } catch {
    // Ignore storage errors
  }
  return 'en';
}

i18n.use(initReactI18next).init({
  resources,
  lng: typeof window !== 'undefined' ? getInitialLang() : 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

const SCRIPT_FONTS = {
  hi: 'Noto+Sans+Devanagari:wght@400;500;600;700',
  mr: 'Noto+Sans+Devanagari:wght@400;500;600;700',
  ne: 'Noto+Sans+Devanagari:wght@400;500;600;700',
  bn: 'Noto+Sans+Bengali:wght@400;500;600;700',
  as: 'Noto+Sans+Bengali:wght@400;500;600;700',
  gu: 'Noto+Sans+Gujarati:wght@400;500;600;700',
  ta: 'Noto+Sans+Tamil:wght@400;500;600;700',
  te: 'Noto+Sans+Telugu:wght@400;500;600;700',
  kn: 'Noto+Sans+Kannada:wght@400;500;600;700',
  ml: 'Noto+Sans+Malayalam:wght@400;500;600;700',
  pa: 'Noto+Sans+Gurmukhi:wght@400;500;600;700',
  or: 'Noto+Sans+Oriya:wght@400;500;600;700',
  ar: 'Noto+Naskh+Arabic:wght@400;500;600;700',
  ur: 'Noto+Naskh+Arabic:wght@400;500;600;700&family=Noto+Nastaliq+Urdu:wght@400;500;600;700',
  zh: 'Noto+Sans+SC:wght@400;500;600;700',
  ja: 'Noto+Sans+JP:wght@400;500;600;700',
  ko: 'Noto+Sans+KR:wght@400;500;600;700',
};

const loadedFontFamilies = new Set();

function ensureScriptFont(code) {
  if (typeof document === 'undefined') return;
  const family = SCRIPT_FONTS[code];
  if (!family || loadedFontFamilies.has(family)) return;
  loadedFontFamilies.add(family);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`;
  document.head.appendChild(link);
}

export function applyDocumentDirection(code) {
  if (typeof document === 'undefined') return;
  const dir = RTL_LANGS.has(code) ? 'rtl' : 'ltr';
  document.documentElement.lang = code;
  document.documentElement.dir = dir;
  ensureScriptFont(code);
  const title = resources[code]?.translation?.meta?.title;
  if (title) document.title = title;
}

applyDocumentDirection(i18n.language);

// Preload Hindi & Bengali scripts so native button labels render crisply on the welcome screen
ensureScriptFont('hi');
ensureScriptFont('bn');

i18n.on('languageChanged', (code) => {
  applyDocumentDirection(code);
  try {
    window.sessionStorage.setItem(SESSION_LANG_KEY, code);
  } catch {
    // Ignore storage errors
  }
});

export default i18n;
