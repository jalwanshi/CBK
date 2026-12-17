import { usePreferences } from '../context/PreferencesContext';
import type { Language } from '../i18n/translations';
import type { ThemePreference } from '../lib/themeTokens';
import { LanguageIcon, MonitorIcon, MoonIcon, SunIcon } from './Icons';

export type ControlLayout = 'compact' | 'rail' | 'sidebar';

const THEME_ORDER: ThemePreference[] = ['system', 'light', 'dark'];
const LANG_ORDER: Language[] = ['en', 'hi', 'hinglish'];

export function PreferenceButtons({ layout }: { layout: ControlLayout }) {
  const {
    theme,
    themePreference,
    setThemePreference,
    toggleTheme,
    lang,
    setLang,
    toggleLang,
    t,
  } = usePreferences();
  const isDark = theme === 'dark';

  const langAria =
    lang === 'en'
      ? t.controls.switchToHindi
      : lang === 'hi'
        ? t.controls.switchToHinglish
        : t.controls.switchToEnglish;

  const nextThemeLabel =
    themePreference === 'system'
      ? t.controls.switchToLight
      : themePreference === 'light'
        ? t.controls.switchToDark
        : t.controls.switchToSystem;

  const currentThemeLabel =
    themePreference === 'system'
      ? t.controls.themeSystem
      : themePreference === 'light'
        ? t.controls.themeLight
        : t.controls.themeDark;

  const ActiveThemeIcon =
    themePreference === 'system' ? MonitorIcon : isDark ? SunIcon : MoonIcon;

  if (layout === 'compact') {
    return (
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={toggleLang}
          aria-label={langAria}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm font-semibold text-[var(--text)] transition active:scale-[0.97] hover:bg-[var(--surface-sunken)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
        >
          <LanguageIcon className="h-4 w-4 text-[var(--primary)]" />
          <span>{t.controls.shortTargetLang}</span>
        </button>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`${t.controls.themeSectionLabel}: ${currentThemeLabel}. ${nextThemeLabel}`}
          title={`${currentThemeLabel} — ${nextThemeLabel}`}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text)] transition active:scale-[0.97] hover:bg-[var(--surface-sunken)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
        >
          <ActiveThemeIcon className="h-4 w-4 text-[var(--accent)] transition-transform duration-200" />
          <span className="hidden min-[480px]:inline">{currentThemeLabel}</span>
        </button>
      </div>
    );
  }

  if (layout === 'rail') {
    return (
      <div className="flex w-full flex-col items-center gap-2">
        <button
          type="button"
          onClick={toggleLang}
          aria-label={langAria}
          title={langAria}
          className="flex min-h-[44px] w-full flex-col items-center justify-center gap-0.5 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-1 py-1.5 text-[11px] font-semibold text-[var(--text)] transition active:scale-[0.97] hover:bg-[var(--surface-raised)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
        >
          <LanguageIcon className="h-4 w-4 text-[var(--primary)]" />
          <span>{t.controls.shortTargetLang}</span>
        </button>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`${t.controls.themeSectionLabel}: ${currentThemeLabel}. ${nextThemeLabel}`}
          title={`${currentThemeLabel} — ${nextThemeLabel}`}
          className="flex min-h-[44px] w-full flex-col items-center justify-center gap-0.5 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-1 py-1.5 text-[11px] font-semibold text-[var(--text)] transition active:scale-[0.97] hover:bg-[var(--surface-raised)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
        >
          <ActiveThemeIcon className="h-4 w-4 text-[var(--accent)]" />
          <span className="max-w-full break-words text-center leading-tight">{currentThemeLabel}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 px-0.5 text-xs font-semibold text-[var(--text-muted)]">
          <LanguageIcon className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>{t.controls.languageSectionLabel}</span>
        </p>
        <div
          role="group"
          aria-label={t.controls.languageSectionLabel}
          className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] p-1"
        >
          {LANG_ORDER.map((code) => {
            const active = lang === code;
            const label =
              code === 'en'
                ? t.controls.langEnglish
                : code === 'hi'
                  ? t.controls.langHindi
                  : t.controls.langHinglish;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={active}
                onClick={() => setLang(code)}
                className={`flex min-h-[44px] items-center justify-center rounded-lg px-1.5 text-[clamp(0.6875rem,2.7vw,0.75rem)] font-semibold transition active:scale-[0.97] ${
                  active
                    ? 'bg-[var(--surface)] text-[var(--primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <span className="break-words text-center leading-tight">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        role="group"
        aria-label={t.controls.themeSectionLabel}
        className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] p-1"
      >
        {THEME_ORDER.map((mode) => {
          const active = themePreference === mode;
          const label =
            mode === 'system'
              ? t.controls.themeSystem
              : mode === 'light'
                ? t.controls.themeLight
                : t.controls.themeDark;
          const Icon =
            mode === 'system' ? MonitorIcon : mode === 'light' ? SunIcon : MoonIcon;
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={active}
              onClick={() => setThemePreference(mode)}
              className={`flex min-h-[44px] items-center justify-center gap-1 rounded-lg px-1.5 text-[clamp(0.6875rem,2.7vw,0.75rem)] font-semibold transition active:scale-[0.97] ${
                active
                  ? 'bg-[var(--surface)] text-[var(--primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="break-words text-center leading-tight">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
