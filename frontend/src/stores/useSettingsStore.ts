import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'system' | 'light' | 'dark';
export type LanguageCode = 'en' | 'hi' | 'bn';
export type DefaultFormat = 'mp4' | 'webm' | 'mp3' | 'm4a' | 'opus';

interface SettingsState {
  theme: ThemeMode;
  defaultQuality: number;
  defaultFormat: DefaultFormat;
  autoSave: boolean;
  language: LanguageCode;
  consentAccepted: boolean;
  installDismissed: boolean;
  setTheme: (theme: ThemeMode) => void;
  setDefaultQuality: (quality: number) => void;
  setDefaultFormat: (format: DefaultFormat) => void;
  setAutoSave: (autoSave: boolean) => void;
  setLanguage: (language: LanguageCode) => void;
  acceptConsent: () => void;
  dismissInstall: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'system',
      defaultQuality: 1080,
      defaultFormat: 'mp4',
      autoSave: true,
      language: 'en',
      consentAccepted: false,
      installDismissed: false,
      setTheme: (theme) => set({ theme }),
      setDefaultQuality: (defaultQuality) => set({ defaultQuality }),
      setDefaultFormat: (defaultFormat) => set({ defaultFormat }),
      setAutoSave: (autoSave) => set({ autoSave }),
      setLanguage: (language) => set({ language }),
      acceptConsent: () => set({ consentAccepted: true }),
      dismissInstall: () => set({ installDismissed: true }),
    }),
    {
      name: 'grabit-settings',
    },
  ),
);
