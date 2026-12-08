import { useCallback } from 'react';
import { useSettingsStore, type LanguageCode } from '../stores/useSettingsStore';
import en from './en.json';
import hi from './hi.json';
import bn from './bn.json';

const dictionaries: Record<LanguageCode, Record<string, unknown>> = { en, hi, bn };

function lookup(obj: Record<string, unknown>, path: string): string | undefined {
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (!current || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === 'string' ? current : undefined;
}

export function useI18n() {
  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>): string => {
      const raw = lookup(dictionaries[language], key) ?? lookup(dictionaries.en, key) ?? key;
      if (!vars) return raw;
      return raw.replace(/\{\{(\w+)\}\}/g, (_, k) =>
        vars[k] !== undefined ? String(vars[k]) : `{{${k}}}`,
      );
    },
    [language],
  );

  return { t, language, setLanguage };
}
