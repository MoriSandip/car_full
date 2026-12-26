import React, {
  PropsWithChildren,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { mobileTheme } from '../theme/mobile-theme';
import { MobilePaletteContext } from '../theme/mobile-palette-context';
import { translate, type TranslationKey } from './translations';

export type MobileLanguage = 'en' | 'hi';
export type MobileThemeMode = 'light' | 'dark';

type MobileSettingsContextValue = {
  language: MobileLanguage;
  themeMode: MobileThemeMode;
  palette: typeof mobileTheme.colors;
  t: (key: TranslationKey) => string;
  setLanguage: (language: MobileLanguage) => void;
  setThemeMode: (themeMode: MobileThemeMode) => void;
};

const STORAGE_KEY = 'carwash.mobile-settings';
const MobileSettingsContext =
  createContext<MobileSettingsContextValue | null>(null);
const fallbackSettings: MobileSettingsContextValue = {
  language: 'en',
  themeMode: 'light',
  palette: mobileTheme.colors,
  t: key => translate('en', key),
  setLanguage: () => undefined,
  setThemeMode: () => undefined,
};

export const MobileSettingsProvider = ({ children }: PropsWithChildren) => {
  const [language, setLanguageState] = useState<MobileLanguage>('en');
  const [themeMode, setThemeModeState] =
    useState<MobileThemeMode>('light');

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then(value => {
        if (!mounted || !value) return;
        const saved = JSON.parse(value) as {
          language?: MobileLanguage;
          themeMode?: MobileThemeMode;
        };
        if (saved.language === 'en' || saved.language === 'hi') {
          setLanguageState(saved.language);
        }
        if (saved.themeMode === 'light' || saved.themeMode === 'dark') {
          setThemeModeState(saved.themeMode);
        }
      })
      .catch(() => {
        console.warn('Could not restore mobile app settings.');
      });
    return () => {
      mounted = false;
    };
  }, []);

  const save = useCallback(
    (nextLanguage: MobileLanguage, nextTheme: MobileThemeMode) => {
    AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ language: nextLanguage, themeMode: nextTheme }),
    ).catch(() => {
      console.warn('Could not save mobile app settings.');
    });
    },
    [],
  );

  const setLanguage = useCallback(
    (nextLanguage: MobileLanguage) => {
      setLanguageState(nextLanguage);
      save(nextLanguage, themeMode);
    },
    [save, themeMode],
  );

  const setThemeMode = useCallback(
    (nextTheme: MobileThemeMode) => {
      setThemeModeState(nextTheme);
      save(language, nextTheme);
    },
    [language, save],
  );

  const t = useCallback(
    (key: TranslationKey) => translate(language, key),
    [language],
  );
  const palette =
    themeMode === 'dark' ? mobileTheme.darkColors : mobileTheme.colors;

  const value = useMemo(
    () => ({
      language,
      themeMode,
      palette,
      t,
      setLanguage,
      setThemeMode,
    }),
    [language, themeMode, palette, setLanguage, setThemeMode, t],
  );

  return (
    <MobileSettingsContext.Provider value={value}>
      <MobilePaletteContext.Provider value={palette}>
        {children}
      </MobilePaletteContext.Provider>
    </MobileSettingsContext.Provider>
  );
};

export const useMobileSettings = () => {
  const context = useContext(MobileSettingsContext);
  return context ?? fallbackSettings;
};
