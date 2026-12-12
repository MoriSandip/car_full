import type { MobileLanguage } from './mobile-settings';

const translations = {
  en: {
    settings: 'Settings',
    appearance: 'Appearance',
    appearanceSubtitle: 'Choose how CarWash looks on this device.',
    lightTheme: 'Light',
    darkTheme: 'Dark',
    language: 'Language',
    languageSubtitle: 'Select your preferred app language.',
    english: 'English',
    hindi: 'Hindi',
    account: 'Account',
    signOut: 'Sign out',
    signOutSubtitle: 'End your current secure session.',
    onboarding: 'Welcome',
    continue: 'Continue',
    getStarted: 'Get started',
    noDataTitle: 'Nothing here yet',
    noDataMessage: 'There is no data to show right now.',
    noInternetTitle: 'You are offline',
    noInternetMessage:
      'Check your internet connection and try again.',
    retry: 'Try again',
  },
  hi: {
    settings: 'सेटिंग्स',
    appearance: 'रंग रूप',
    appearanceSubtitle: 'इस डिवाइस पर CarWash का लुक चुनें।',
    lightTheme: 'लाइट',
    darkTheme: 'डार्क',
    language: 'भाषा',
    languageSubtitle: 'अपनी पसंदीदा ऐप भाषा चुनें।',
    english: 'अंग्रेज़ी',
    hindi: 'हिंदी',
    account: 'अकाउंट',
    signOut: 'साइन आउट',
    signOutSubtitle: 'वर्तमान सुरक्षित सत्र समाप्त करें।',
    onboarding: 'स्वागत',
    continue: 'आगे बढ़ें',
    getStarted: 'शुरू करें',
    noDataTitle: 'अभी कोई डेटा नहीं',
    noDataMessage: 'इस समय दिखाने के लिए कोई डेटा नहीं है।',
    noInternetTitle: 'आप ऑफ़लाइन हैं',
    noInternetMessage: 'इंटरनेट कनेक्शन जांचें और फिर कोशिश करें।',
    retry: 'फिर कोशिश करें',
  },
} as const;

export type TranslationKey = keyof (typeof translations)['en'];

export const translate = (
  language: MobileLanguage,
  key: TranslationKey,
) => translations[language][key];
