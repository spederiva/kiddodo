import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { subscribeTranslations } from '../services/translationService';
import { TranslationDoc } from '../types/models';
import { EN_DEFAULTS } from './defaults/en';
import { HE_DEFAULTS } from './defaults/he';

export interface LanguageOption {
  langCode: string;
  name: string;
  dir: 'ltr' | 'rtl';
  enabled: boolean;
}

interface I18nContextValue {
  lang: string;
  dir: 'ltr' | 'rtl';
  availableLanguages: LanguageOption[];
  firestoreDocs: Record<string, TranslationDoc>;
  setLanguage: (langCode: string) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);
const LANG_STORAGE_KEY = 'kiddodo_lang';

const BUILTIN_LANGUAGES: Record<string, { name: string; dir: 'ltr' | 'rtl'; strings: Record<string, string> }> = {
  en: { name: 'English', dir: 'ltr', strings: EN_DEFAULTS },
  he: { name: 'עברית', dir: 'rtl', strings: HE_DEFAULTS },
};

export function I18nProvider({
  children,
  authenticated,
  preferredLang,
}: {
  children: React.ReactNode;
  authenticated: boolean;
  preferredLang?: string | null;
}) {
  const [lang, setLangState] = useState<string>(() => {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return saved || 'en';
  });
  const [firestoreDocs, setFirestoreDocs] = useState<Record<string, TranslationDoc>>({});

  useEffect(() => {
    if (preferredLang) {
      setLangState(preferredLang);
      localStorage.setItem(LANG_STORAGE_KEY, preferredLang);
    }
  }, [preferredLang]);

  useEffect(() => {
    if (!authenticated) return;
    return subscribeTranslations((docs) => {
      setFirestoreDocs(docs);
    });
  }, [authenticated]);

  const availableLanguages = useMemo<LanguageOption[]>(() => {
    const map = new Map<string, LanguageOption>();
    map.set('en', { langCode: 'en', name: 'English', dir: 'ltr', enabled: true });
    map.set('he', { langCode: 'he', name: 'עברית', dir: 'rtl', enabled: true });

    for (const [code, doc] of Object.entries(firestoreDocs)) {
      map.set(code, {
        langCode: code,
        name: doc.name,
        dir: doc.dir,
        enabled: doc.enabled,
      });
    }
    return Array.from(map.values()).filter((l) => l.enabled);
  }, [firestoreDocs]);

  const dir: 'ltr' | 'rtl' = useMemo(() => {
    const fsDoc = firestoreDocs[lang];
    if (fsDoc?.dir) return fsDoc.dir;
    return BUILTIN_LANGUAGES[lang]?.dir ?? (lang === 'he' ? 'rtl' : 'ltr');
  }, [firestoreDocs, lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const setLanguage = useCallback((langCode: string) => {
    setLangState(langCode);
    localStorage.setItem(LANG_STORAGE_KEY, langCode);
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>): string => {
      const override = firestoreDocs[lang]?.strings?.[key];
      const builtin = BUILTIN_LANGUAGES[lang]?.strings?.[key];
      const fallback = EN_DEFAULTS[key];
      let value = override ?? builtin ?? fallback ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          value = value.replaceAll(`{${k}}`, String(v));
        }
      }
      return value;
    },
    [firestoreDocs, lang]
  );

  return (
    <I18nContext.Provider
      value={{
        lang,
        dir,
        availableLanguages,
        firestoreDocs,
        setLanguage,
        t,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
