import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { translations, type Language, type TranslationBundle } from '../i18n/translations';
import {
  THEME_APPLE_BAR_STYLE,
  THEME_META_COLOR,
  type ResolvedTheme,
  type ThemePreference,
} from '../lib/themeTokens';

export type Theme = ResolvedTheme;
export type { ThemePreference };

const THEME_STORAGE_KEY = 'safarbook:theme';
const LANG_STORAGE_KEY = 'safarbook:lang';
const LEGACY_THEME_KEY = 'gadi-booking:theme';
const LEGACY_LANG_KEY = 'gadi-booking:lang';

interface PreferencesContextValue {
  theme: ResolvedTheme;
  themePreference: ThemePreference;
  toggleTheme: () => void;
  setTheme: (theme: ThemePreference) => void;
  setThemePreference: (theme: ThemePreference) => void;
  lang: Language;
  toggleLang: () => void;
  setLang: (lang: Language) => void;
  t: TranslationBundle;
}

const PREFS_CTX_KEY = '__safarbook_preferences_ctx__';
const PreferencesContext = ((import.meta.env.DEV &&
  (globalThis as Record<string, unknown>)[PREFS_CTX_KEY]) ||
  createContext<PreferencesContextValue | null>(null)) as ReturnType<
  typeof createContext<PreferencesContextValue | null>
>;
if (import.meta.env.DEV) {
  (globalThis as Record<string, unknown>)[PREFS_CTX_KEY] = PreferencesContext;
}

function getSystemIsDark(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
}

function getInitialThemePreference(): ThemePreference {
  try {
    const saved =
      localStorage.getItem(THEME_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_THEME_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'system';
}

function getInitialLang(): Language {
  try {
    const saved =
      localStorage.getItem(LANG_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_LANG_KEY);
    if (saved === 'en' || saved === 'hi' || saved === 'hinglish') return saved;
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'en';
}

function applyDomTheme(resolved: ResolvedTheme) {
  const isDark = resolved === 'dark';
  const root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.style.colorScheme = resolved;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', THEME_META_COLOR[resolved]);
  }
  const metaApple = document.querySelector(
    'meta[name="apple-mobile-web-app-status-bar-style"]',
  );
  if (metaApple) {
    metaApple.setAttribute('content', THEME_APPLE_BAR_STYLE[resolved]);
  }
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(
    getInitialThemePreference,
  );
  const [systemDark, setSystemDark] = useState<boolean>(getSystemIsDark);
  const [lang, setLang] = useState<Language>(getInitialLang);
  const transitionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: ResolvedTheme =
    themePreference === 'system'
      ? systemDark
        ? 'dark'
        : 'light'
      : themePreference;

  useEffect(() => {
    applyDomTheme(resolvedTheme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themePreference);
    } catch {
      // Ignore storage write errors
    }
  }, [resolvedTheme, themePreference]);

  const setThemePreference = useCallback((next: ThemePreference) => {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      root.classList.remove('theme-switching');
      transitionTimerRef.current = null;
    }, 220);
    setThemePreferenceState(next);
  }, []);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'hinglish' ? 'en-IN' : lang;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage write errors
    }
  }, [lang]);

  const toggleTheme = useCallback(() => {
    setThemePreference(
      themePreference === 'system'
        ? 'light'
        : themePreference === 'light'
          ? 'dark'
          : 'system',
    );
  }, [themePreference, setThemePreference]);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      theme: resolvedTheme,
      themePreference,
      setTheme: setThemePreference,
      setThemePreference,
      toggleTheme,
      lang,
      setLang,
      toggleLang: () =>
        setLang((prev) =>
          prev === 'en' ? 'hi' : prev === 'hi' ? 'hinglish' : 'en',
        ),
      t: translations[lang],
    }),
    [resolvedTheme, themePreference, setThemePreference, toggleTheme, lang],
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used inside PreferencesProvider');
  }
  return ctx;
}
