// Gives every component the saved settings, a way to change them, and the
// translate function for the current language.
//
//   const { settings, update } = useSettings();
//   update((s) => { s.length = 'long'; });   // change a copy, it is saved for you
//   const t = useT();                         // t('start') -> 'התחל משחק' / 'Start game'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { paletteColor } from '../../shared/config.ts';
import { translate, type Translate } from '../i18n/strings.ts';
import { loadSettings, saveSettings, type Settings } from './settings.ts';

interface SettingsValue {
  settings: Settings;
  update: (change: (copy: Settings) => void) => void;
  t: Translate;
  colorName: (index: number) => string;
}

const SettingsContext = createContext<SettingsValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(loadSettings);

  const update = useCallback((change: (copy: Settings) => void) => {
    setSettings((old) => {
      const next = structuredClone(old);
      change(next);
      saveSettings(next);
      return next;
    });
  }, []);

  const value = useMemo((): SettingsValue => {
    const { lang } = settings;
    return {
      settings,
      update,
      t: (key, ...args) => translate(lang, key, ...args),
      colorName: (i) => paletteColor(i)[lang],
    };
  }, [settings, update]);

  // The page itself follows the language: Hebrew reads right to left.
  useEffect(() => {
    document.documentElement.lang = settings.lang;
    document.documentElement.dir = settings.lang === 'he' ? 'rtl' : 'ltr';
  }, [settings.lang]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error('useSettings needs a SettingsProvider above it');
  return value;
}
export const useT = (): Translate => useSettings().t;
