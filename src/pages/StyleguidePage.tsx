import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BrandIcon, BrandLogo } from '../components/BrandLogo';
import { PreferenceButtons } from '../components/PreferenceButtons';
import {
  ArrowLeftIcon,
  BookingsIcon,
  CalendarIcon,
  CarIcon,
  ChevronRightIcon,
  GoogleIcon,
  HomeIcon,
  LanguageIcon,
  LogoutIcon,
  MoonIcon,
  MoreIcon,
  PhoneIcon,
  PlusIcon,
  RouteIcon,
  SearchIcon,
  SettingsIcon,
  SunIcon,
  UserIcon,
  UsersIcon,
  WalletIcon,
} from '../components/Icons';
import { usePreferences } from '../context/PreferencesContext';
import { getChartThemePalette } from '../lib/themeTokens';

interface TokenSwatch {
  name: string;
  token: string;
  lightHex: string;
  darkHex: string;
  purpose: string;
}

const CORE_TOKENS: TokenSwatch[] = [
  { name: 'Background', token: '--bg', lightHex: '#F7F6F2', darkHex: '#061121', purpose: 'Warm off-white / Deep navy-black' },
  { name: 'Surface', token: '--surface', lightHex: '#FFFFFF', darkHex: '#0B1F3A', purpose: 'Primary cards & sheets' },
  { name: 'Surface Raised', token: '--surface-raised', lightHex: '#FFFFFF', darkHex: '#10294B', purpose: 'Popovers, FAB menu, raised bars' },
  { name: 'Surface Sunken', token: '--surface-sunken', lightHex: '#EFECE4', darkHex: '#08172D', purpose: 'Input wells & nested info panels' },
  { name: 'Border', token: '--border', lightHex: '#E2DFD5', darkHex: '#1D375E', purpose: 'Hairlines & dark card elevation' },
  { name: 'Text Primary', token: '--text', lightHex: '#0B1F3A', darkHex: '#F1F5F9', purpose: 'Headings & primary INR numbers' },
  { name: 'Text Muted', token: '--text-muted', lightHex: '#526075', darkHex: '#9EB0C9', purpose: 'Subtitles & secondary labels (AA)' },
  { name: 'Primary (Navy)', token: '--primary', lightHex: '#0B1F3A', darkHex: '#D4A24C', purpose: 'Primary action & active focus' },
  { name: 'Accent (Gold)', token: '--accent', lightHex: '#D4A24C', darkHex: '#E0B463', purpose: 'Highlights, badges & pending cue' },
  { name: 'Success', token: '--success', lightHex: '#047857', darkHex: '#34D399', purpose: 'Paid, Ongoing, Completed' },
  { name: 'Warning', token: '--warning', lightHex: '#B45309', darkHex: '#FBBF24', purpose: 'Partly paid, Doc expiry' },
  { name: 'Danger', token: '--danger', lightHex: '#B91C1C', darkHex: '#F87171', purpose: 'Cancelled, Delete, Errors' },
  { name: 'Info', token: '--info', lightHex: '#1D4ED8', darkHex: '#60A5FA', purpose: 'Booked & trip timeline cue' },
];

const CHART_TOKENS = [
  { name: 'Chart 1 (Primary)', lightHex: '#0B1F3A', darkHex: '#D4A24C' },
  { name: 'Chart 2 (Gold)', lightHex: '#D4A24C', darkHex: '#60A5FA' },
  { name: 'Chart 3 (Emerald)', lightHex: '#059669', darkHex: '#34D399' },
  { name: 'Chart 4 (Info Blue)', lightHex: '#2563EB', darkHex: '#818CF8' },
  { name: 'Chart 5 (Amber)', lightHex: '#D97706', darkHex: '#FBBF24' },
  { name: 'Chart 6 (Slate)', lightHex: '#475569', darkHex: '#94A3B8' },
];

const MONTHLY_SAMPLE = [
  { month: 'Jul', income: 42000 },
  { month: 'Aug', income: 58500 },
  { month: 'Sep', income: 51200 },
  { month: 'Oct', income: 76000 },
  { month: 'Nov', income: 94500 },
  { month: 'Dec', income: 88000 },
];

const DONUT_SAMPLE = [
  { name: 'Received', value: 88000 },
  { name: 'Pending', value: 24500 },
];

const CAR_SAMPLE = [
  { car: 'Ertiga (UP45)', income: 68500 },
  { car: 'Dzire (UP45)', income: 44000 },
  { car: 'Innova (UP32)', income: 52000 },
];

const SPACING_STEPS = [4, 8, 12, 16, 20, 24, 32, 44];
const RADIUS_STEPS = [
  { label: 'sm · 8px', value: '8px' },
  { label: 'md · 12px', value: '12px' },
  { label: 'lg · 16px', value: '16px' },
  { label: 'xl · 24px', value: '24px' },
  { label: 'pill · 9999px', value: '9999px' },
];

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section
      className="min-w-0 space-y-3 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
      style={{ boxShadow: 'var(--shadow-sm)' }}
    >
      <div className="space-y-0.5">
        <h2 className="text-heading font-bold tracking-tight text-[var(--text)]">
          {title}
        </h2>
        {subtitle ? (
          <p className="text-caption text-[var(--text-muted)]">{subtitle}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export function StyleguidePage() {
  const { theme, setTheme } = usePreferences();
  const [searchParams] = useSearchParams();
  const isDark = theme === 'dark';

  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [fareChoice, setFareChoice] = useState<'base_km' | 'per_km' | 'fixed'>('base_km');
  const [filterChip, setFilterChip] = useState<'all' | 'booked' | 'ongoing' | 'completed' | 'cancelled'>('all');
  const [payMode, setPayMode] = useState<'cash' | 'upi' | 'bank'>('upi');
  const [fabOpen, setFabOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [countTarget, setCountTarget] = useState(125000);
  const [countValue, setCountValue] = useState(125000);
  const [paidGlow, setPaidGlow] = useState(false);
  const [sampleInput, setSampleInput] = useState('2500');
  const sheetTitleId = useId();
  const dialogTitleId = useId();
  const closeSheetBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const paramTheme = searchParams.get('theme');
    if (paramTheme === 'dark' || paramTheme === 'light') {
      setTheme(paramTheme);
    }
  }, [searchParams, setTheme]);

  useEffect(() => {
    const start = 0;
    const end = countTarget;
    const duration = 320;
    const startTime = performance.now();
    let raf = 0;
    function tick(now: number) {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCountValue(Math.round(start + (end - start) * eased));
      if (progress < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [countTarget]);

  useEffect(() => {
    if (sheetOpen) closeSheetBtnRef.current?.focus();
  }, [sheetOpen]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setSheetOpen(false);
        setDialogOpen(false);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const palette = getChartThemePalette(theme);
  const chartAxis = palette.axis;
  const chartGrid = palette.grid;
  const primaryStroke = palette.chart1;
  const goldAccent = palette.chart2;
  const tooltipStyle = {
    backgroundColor: palette.tooltipBg,
    borderColor: palette.tooltipBorder,
    borderRadius: '12px',
    color: palette.tooltipText,
    fontSize: '12px',
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      {/* Sticky Top App Bar */}
      <header className="pt-safe sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/90 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <BrandIcon className="h-9 w-9 rounded-xl ring-1 ring-[var(--accent)]/40" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--warning)] dark:text-[var(--accent)]">
                DEV STYLEGUIDE · TOKENS & FONTS
              </p>
              <h1 className="truncate text-heading font-bold">
                SafarBook Native Design System
              </h1>
            </div>
          </div>

          <PreferenceButtons layout="compact" />
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl space-y-5 overflow-x-hidden px-4 pt-5 pb-28">
        {/* 1. Brand Header + Semantic Color Tokens */}
        <Section
          title="1. Color Tokens (Light & Dark) & Brand Identity"
          subtitle="Semantic variables only. Warm off-white (#F7F6F2) in Light, deep navy-black (#061121) in Dark, WCAG AA contrast."
        >
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#EFECE4] p-3.5 dark:bg-[#08172D]">
            <BrandLogo className="h-8 w-auto" />
            <div className="flex items-center gap-2 text-xs font-semibold tabular-nums">
              <span className="rounded-full bg-[#0B1F3A] px-2.5 py-1 text-white dark:bg-[#D4A24C] dark:text-[#0B1F3A]">
                Mode: {isDark ? 'Dark' : 'Light'}
              </span>
              <span className="rounded-full border border-[#D4A24C]/50 bg-[#D4A24C]/15 px-2.5 py-1 text-[#0B1F3A] dark:text-[#E0B463]">
                Navy #0B1F3A · Gold #D4A24C
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {CORE_TOKENS.map((sw) => {
              const activeHex = isDark ? sw.darkHex : sw.lightHex;
              return (
                <div
                  key={sw.token}
                  className="flex items-center gap-3 rounded-xl border border-[#E2DFD5] bg-[#F7F6F2]/60 p-2.5 dark:border-[#1D375E] dark:bg-[#08172D]"
                >
                  <span
                    className="h-11 w-11 shrink-0 rounded-xl border border-black/10 shadow-xs dark:border-white/15"
                    style={{ backgroundColor: activeHex }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold">{sw.name}</p>
                    <p className="font-mono text-[11px] text-[#526075] dark:text-[#9EB0C9]">
                      {sw.token} · {activeHex}
                    </p>
                    <p className="truncate text-[11px] text-[#526075] dark:text-[#9EB0C9]">
                      {sw.purpose}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-1.5 pt-1">
            <p className="text-xs font-semibold text-[#526075] dark:text-[#9EB0C9]">
              6 Chart Palette Tokens
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {CHART_TOKENS.map((c) => {
                const hex = isDark ? c.darkHex : c.lightHex;
                return (
                  <div
                    key={c.name}
                    className="min-w-0 rounded-xl border border-[#E2DFD5] p-2 text-center dark:border-[#1D375E]"
                  >
                    <div
                      className="mx-auto mb-1.5 h-6 w-full rounded-lg"
                      style={{ backgroundColor: hex }}
                    />
                    <p className="truncate text-[10px] font-semibold">{c.name}</p>
                    <p className="font-mono text-[10px] opacity-75">{hex}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </Section>

        {/* 2. Typography Scale, Spacing & Radii */}
        <Section
          title="2. Fluid Typography (Hindi + English), Tabular Numbers, Spacing & Radii"
          subtitle="4px spacing grid, radii (8/12/16/24/pill), max 2 font weights per screen, tabular INR formatting, 16px+ inputs."
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="min-w-0 space-y-3 rounded-xl bg-[#EFECE4]/70 p-4 dark:bg-[#08172D]">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526075] dark:text-[#9EB0C9]">
                  Display · clamp(1.75rem, 4vw, 2.25rem)
                </p>
                <p
                  className="font-bold tracking-tight tabular-nums"
                  style={{ fontSize: 'clamp(1.75rem, 4vw, 2.25rem)', lineHeight: 1.2 }}
                >
                  ₹ 1,25,000
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526075] dark:text-[#9EB0C9]">
                  Title · clamp(1.25rem, 2.5vw, 1.5rem)
                </p>
                <p
                  className="font-bold"
                  style={{ fontSize: 'clamp(1.25rem, 2.5vw, 1.5rem)', lineHeight: 1.35 }}
                >
                  अपनी गाड़ी की बुकिंग और हिसाब / SafarBook Manager
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526075] dark:text-[#9EB0C9]">
                  Heading · 16px SemiBold
                </p>
                <p className="text-base font-semibold leading-[1.45]">
                  Bhiti → Ayodhya Airport · 13 Dec 2026
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526075] dark:text-[#9EB0C9]">
                  Body · 14px min (16px inputs) · Hindi tuned line-height (1.55)
                </p>
                <p className="text-sm leading-[1.55] text-[#526075] dark:text-[#9EB0C9]">
                  बिना डबल बुकिंग के अपनी गाड़ी, ग्राहक, किराया और A4 बिल एक जगह संभालें।
                </p>
              </div>
            </div>

            <div className="min-w-0 space-y-4">
              <div>
                <p className="mb-2 text-xs font-semibold text-[#526075] dark:text-[#9EB0C9]">
                  4px Spacing Scale
                </p>
                <div className="flex flex-wrap items-end gap-2">
                  {SPACING_STEPS.map((px) => (
                    <div key={px} className="flex flex-col items-center gap-1">
                      <div
                        className="rounded-sm bg-[#0B1F3A] dark:bg-[#D4A24C]"
                        style={{ width: `${px}px`, height: '16px' }}
                      />
                      <span className="font-mono text-[10px]">{px}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-[#526075] dark:text-[#9EB0C9]">
                  Radius Scale
                </p>
                <div className="flex flex-wrap gap-2">
                  {RADIUS_STEPS.map((r) => (
                    <span
                      key={r.label}
                      className="border border-[#E2DFD5] bg-[#EFECE4] px-3 py-1.5 text-xs font-semibold dark:border-[#1D375E] dark:bg-[#10294B]"
                      style={{ borderRadius: r.value }}
                    >
                      {r.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Section>

        {/* 3. Buttons & Inputs & Segmented / Chips */}
        <Section
          title="3. Buttons, Inputs (16px), Chips & Segmented Controls"
          subtitle="All tap targets >= 44px, active scale 0.97 press feedback, tabular ₹ prefix inputs."
        >
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setToastMsg('Primary action tapped!')}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0B1F3A] px-4 text-sm font-semibold text-white transition active:scale-[0.97] hover:bg-[#132E53] dark:bg-[#D4A24C] dark:text-[#061121] dark:hover:bg-[#E0B463]"
            >
              Primary Action
            </button>
            <button
              type="button"
              onClick={() => setToastMsg('Gold Accent tapped!')}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#D4A24C] px-4 text-sm font-bold text-[#0B1F3A] transition active:scale-[0.97] hover:bg-[#E0B463]"
            >
              Gold CTA
            </button>
            <button
              type="button"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E2DFD5] bg-white px-4 text-sm font-semibold text-[#0B1F3A] transition active:scale-[0.97] hover:bg-[#EFECE4] dark:border-[#1D375E] dark:bg-[#10294B] dark:text-slate-100"
            >
              Secondary
            </button>
            <button
              type="button"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-700 transition active:scale-[0.97] dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              Danger Action
            </button>
            <button
              type="button"
              className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl border border-[#E2DFD5] bg-white px-5 text-base font-semibold text-[#0B1F3A] shadow-xs transition active:scale-[0.97] dark:border-[#1D375E] dark:bg-[#10294B] dark:text-slate-100"
            >
              <GoogleIcon className="h-5 w-5" />
              <span>Continue with Google (52px)</span>
            </button>
          </div>

          <div className="grid gap-3 pt-2 sm:grid-cols-3">
            <div className="space-y-1">
              <label htmlFor="sg-amt" className="block text-xs font-semibold text-[#526075] dark:text-[#9EB0C9]">
                Numeric Input (16px, ₹ Prefix)
              </label>
              <div className="flex min-h-[46px] items-center rounded-xl border border-[#E2DFD5] bg-[#EFECE4]/50 px-3 focus-within:border-[#0B1F3A] focus-within:ring-2 focus-within:ring-[#0B1F3A]/20 dark:border-[#1D375E] dark:bg-[#08172D] dark:focus-within:border-[#D4A24C]">
                <span className="mr-2 font-bold text-[#526075] dark:text-[#D4A24C]">₹</span>
                <input
                  id="sg-amt"
                  type="number"
                  inputMode="decimal"
                  value={sampleInput}
                  onChange={(e) => setSampleInput(e.target.value)}
                  className="w-full bg-transparent text-base font-semibold tabular-nums focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="sg-search" className="block text-xs font-semibold text-[#526075] dark:text-[#9EB0C9]">
                Search Picker Input
              </label>
              <div className="relative flex min-h-[46px] items-center rounded-xl border border-[#E2DFD5] bg-[#EFECE4]/50 px-3 focus-within:border-[#0B1F3A] dark:border-[#1D375E] dark:bg-[#08172D]">
                <SearchIcon className="mr-2 h-4 w-4 text-[#526075] dark:text-[#9EB0C9]" />
                <input
                  id="sg-search"
                  type="search"
                  placeholder="Search customer or phone..."
                  className="w-full bg-transparent text-base focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="sg-err" className="block text-xs font-semibold text-red-700 dark:text-red-400">
                Inline Validation Error
              </label>
              <input
                id="sg-err"
                type="text"
                defaultValue="98765"
                className="min-h-[46px] w-full rounded-xl border border-red-500 bg-red-50/40 px-3 text-base text-[#0B1F3A] focus:outline-none dark:border-red-500 dark:bg-red-950/20 dark:text-slate-100"
              />
              <p className="text-xs font-medium text-red-700 dark:text-red-400">
                Enter a valid 10-digit mobile number.
              </p>
            </div>
          </div>

          {/* Segmented control + Filter chips + Payment mode chips */}
          <div className="grid gap-4 pt-2 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#526075] dark:text-[#9EB0C9]">
                Segmented Fare Type Control
              </p>
              <div className="grid grid-cols-3 rounded-xl bg-[#EFECE4] p-1 dark:bg-[#08172D]">
                {(['base_km', 'per_km', 'fixed'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFareChoice(mode)}
                    className={`min-h-[44px] rounded-lg px-2 text-xs font-bold transition ${
                      fareChoice === mode
                        ? 'bg-white text-[#0B1F3A] shadow-xs dark:bg-[#10294B] dark:text-[#D4A24C]'
                        : 'text-[#526075] dark:text-[#9EB0C9]'
                    }`}
                  >
                    {mode === 'base_km' ? 'Base + KM' : mode === 'per_km' ? 'Per KM' : 'Fixed'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#526075] dark:text-[#9EB0C9]">
                Filter Chips & Payment Mode Icon Chips
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'booked', 'ongoing', 'completed', 'cancelled'] as const).map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setFilterChip(chip)}
                    className={`min-h-[38px] rounded-full px-3.5 text-xs font-semibold capitalize transition active:scale-[0.97] ${
                      filterChip === chip
                        ? 'bg-[#0B1F3A] text-white dark:bg-[#D4A24C] dark:text-[#061121]'
                        : 'border border-[#E2DFD5] bg-white text-[#526075] dark:border-[#1D375E] dark:bg-[#10294B] dark:text-[#9EB0C9]'
                    }`}
                  >
                    {chip}
                  </button>
                ))}
                {(['cash', 'upi', 'bank'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPayMode(m)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 text-xs font-bold uppercase transition ${
                      payMode === m
                        ? 'border-[#D4A24C] bg-[#D4A24C]/20 text-[#0B1F3A] dark:text-[#E0B463]'
                        : 'border-[#E2DFD5] bg-white text-[#526075] dark:border-[#1D375E] dark:bg-[#08172D] dark:text-[#9EB0C9]'
                    }`}
                  >
                    <WalletIcon className="h-3.5 w-3.5" />
                    <span>{m}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Section>

        {/* 4. Status Badges (Icon + Color + Label — never color alone) */}
        <Section
          title="4. Status Badges (Icon + Color + Label)"
          subtitle="Accessible in light and dark modes; never communicates by color alone."
        >
          <div className="flex flex-wrap gap-2">
            {[
              { label: 'Booked', cls: 'bg-blue-700 text-white dark:bg-blue-900/70 dark:text-blue-200', dot: '●' },
              { label: 'Ongoing', cls: 'bg-emerald-600 text-white dark:bg-emerald-900/70 dark:text-emerald-200', dot: '▶' },
              { label: 'Completed', cls: 'bg-slate-600 text-white dark:bg-slate-700 dark:text-slate-100', dot: '✓' },
              { label: 'Cancelled', cls: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300', dot: '✕' },
              { label: 'Booking Fully Completed', cls: 'bg-emerald-700 text-white dark:bg-emerald-600 dark:text-white', dot: '★' },
              { label: 'Partly Paid', cls: 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200', dot: '◐' },
              { label: 'Pending', cls: 'bg-[#D4A24C]/20 text-[#0B1F3A] dark:text-[#E0B463]', dot: '◷' },
            ].map((b) => (
              <span
                key={b.label}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${b.cls}`}
              >
                <span aria-hidden="true">{b.dot}</span>
                <span>{b.label}</span>
              </span>
            ))}
          </div>
        </Section>

        {/* 5. Cards & List Rows */}
        <Section
          title="5. Hero Financial Card, Booking Card & List Rows"
          subtitle="Numbers first with tabular-nums, generous touch padding, swipe/tap cues."
        >
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Hero Balance Card */}
            <div className="rounded-2xl bg-gradient-to-br from-[#0B1F3A] to-[#132E53] p-5 text-white shadow-md dark:border dark:border-[#D4A24C]/30">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-300">Pending Balance</p>
                  <p className="mt-1 text-3xl font-bold tracking-tight text-[#D4A24C] tabular-nums">
                    ₹ {countValue.toLocaleString('en-IN')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCountTarget((v) => (v === 125000 ? 48750 : 125000))}
                  className="min-h-[44px] rounded-xl bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/15"
                >
                  Animate ₹
                </button>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-xs tabular-nums">
                <div>
                  <p className="text-slate-300">Total Billed</p>
                  <p className="mt-0.5 text-base font-bold">₹ 3,45,000</p>
                </div>
                <div>
                  <p className="text-slate-300">Received</p>
                  <p className="mt-0.5 text-base font-bold text-emerald-300">₹ 2,20,000</p>
                </div>
              </div>
            </div>

            {/* Booking Card + List Row */}
            <div className="space-y-3">
              <article className="rounded-2xl border border-[#E2DFD5] bg-[#F7F6F2]/70 p-4 dark:border-[#1D375E] dark:bg-[#08172D]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold">Ramesh Tiwari · Ertiga UP45 AB 1234</p>
                    <p className="text-xs text-[#526075] dark:text-[#9EB0C9]">
                      Bhiti → Ayodhya · 15 Dec 2026
                    </p>
                  </div>
                  <span className="rounded-full bg-blue-700 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    ● Booked
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs tabular-nums">
                  <span>Total: <strong>₹ 3,000</strong></span>
                  <span className="font-bold text-[#B45309] dark:text-[#D4A24C]">
                    Pending: ₹ 2,500
                  </span>
                </div>
              </article>

              <div className="flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-[#E2DFD5] bg-white px-3.5 py-2.5 dark:border-[#1D375E] dark:bg-[#10294B]">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#D4A24C]">
                    <PhoneIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Interactive List Row (Swipeable on Phone)</p>
                    <p className="text-xs text-[#526075] dark:text-[#9EB0C9]">
                      Tap for detail · Swipe for Edit / Delete
                    </p>
                  </div>
                </div>
                <ChevronRightIcon className="h-5 w-5 text-[#D4A24C]" />
              </div>
            </div>
          </div>
        </Section>

        {/* 6. Bottom Sheet, Centered Dialog, Toast, Skeleton, Empty & Error */}
        <Section
          title="6. Bottom Sheet, Dialog, Toast, Skeleton & Empty State"
          subtitle="Phone uses 90dvh bottom sheet with drag handle; 840px+ centers dialogs cleanly."
        >
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="min-h-[44px] rounded-xl bg-[#0B1F3A] px-4 text-sm font-semibold text-white dark:bg-[#D4A24C] dark:text-[#061121]"
            >
              Open Bottom Sheet
            </button>
            <button
              type="button"
              onClick={() => setDialogOpen(true)}
              className="min-h-[44px] rounded-xl border border-[#E2DFD5] bg-white px-4 text-sm font-semibold dark:border-[#1D375E] dark:bg-[#10294B]"
            >
              Open Centered Dialog
            </button>
            <button
              type="button"
              onClick={() => setToastMsg('Payment ₹ 1,500 saved')}
              className="min-h-[44px] rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white"
            >
              Trigger Success Toast
            </button>
          </div>

          <div className="grid gap-4 pt-2 sm:grid-cols-2">
            {/* Skeleton Loading Shimmer */}
            <div className="space-y-2.5 rounded-xl border border-[#E2DFD5] p-4 dark:border-[#1D375E]">
              <p className="text-xs font-semibold text-[#526075] dark:text-[#9EB0C9]">
                Skeleton Loading State
              </p>
              <div className="h-4 w-2/3 animate-pulse rounded-md bg-slate-200 dark:bg-[#1D375E]" />
              <div className="h-3 w-1/2 animate-pulse rounded-md bg-slate-200 dark:bg-[#1D375E]" />
              <div className="h-14 w-full animate-pulse rounded-xl bg-slate-200 dark:bg-[#1D375E]" />
            </div>

            {/* Empty State with Icon + Single Primary CTA */}
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#E2DFD5] p-4 text-center dark:border-[#1D375E]">
              <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B1F3A] text-[#D4A24C]">
                <BookingsIcon className="h-6 w-6" />
              </div>
              <p className="text-sm font-bold">No Bookings Yet</p>
              <p className="mt-0.5 text-xs text-[#526075] dark:text-[#9EB0C9]">
                Create your first trip in 30 seconds.
              </p>
              <button
                type="button"
                className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-4 text-xs font-semibold text-white dark:bg-[#D4A24C] dark:text-[#061121]"
              >
                <PlusIcon className="h-4 w-4" />
                <span>New Booking</span>
              </button>
            </div>
          </div>
        </Section>

        {/* 7. Unified Vector Icon System */}
        <Section
          title="7. Icon System Preview"
          subtitle="Uniform stroke weight vector icons (migrating cleanly to lucide-react <Icon> map upon approval)."
        >
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {[
              { name: 'Home', Icon: HomeIcon },
              { name: 'Calendar', Icon: CalendarIcon },
              { name: 'Bookings', Icon: BookingsIcon },
              { name: 'More', Icon: MoreIcon },
              { name: 'Car', Icon: CarIcon },
              { name: 'Wallet', Icon: WalletIcon },
              { name: 'Customer', Icon: UsersIcon },
              { name: 'Route', Icon: RouteIcon },
              { name: 'Phone', Icon: PhoneIcon },
              { name: 'Search', Icon: SearchIcon },
              { name: 'Settings', Icon: SettingsIcon },
              { name: 'Profile', Icon: UserIcon },
              { name: 'Language', Icon: LanguageIcon },
              { name: 'Sun', Icon: SunIcon },
              { name: 'Moon', Icon: MoonIcon },
              { name: 'Logout', Icon: LogoutIcon },
            ].map(({ name, Icon }) => (
              <div
                key={name}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#E2DFD5] p-2.5 text-center dark:border-[#1D375E]"
              >
                <Icon className="h-5 w-5 text-[#0B1F3A] dark:text-[#D4A24C]" />
                <span className="text-[10px] font-medium">{name}</span>
              </div>
            ))}
          </div>
        </Section>

        {/* 8. Theme-Tokenized Charts (Recharts) */}
        <Section
          title="8. Theme-Aware Charts (Recharts)"
          subtitle="Axes, grid, series and tooltips follow light/dark tokens automatically."
        >
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="h-52 min-w-0 rounded-xl border border-[#E2DFD5] p-3 dark:border-[#1D375E]">
              <p className="mb-2 text-xs font-bold">Monthly Income (Area)</p>
              <ResponsiveContainer width="100%" height="85%">
                <AreaChart data={MONTHLY_SAMPLE}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                  <XAxis dataKey="month" stroke={chartAxis} fontSize={11} />
                  <YAxis stroke={chartAxis} fontSize={11} width={44} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area
                    type="monotone"
                    dataKey="income"
                    stroke={primaryStroke}
                    fill={goldAccent}
                    fillOpacity={0.25}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="h-52 min-w-0 rounded-xl border border-[#E2DFD5] p-3 dark:border-[#1D375E]">
              <p className="mb-2 text-xs font-bold">Received vs Pending (Donut)</p>
              <ResponsiveContainer width="100%" height="85%">
                <PieChart>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Pie
                    data={DONUT_SAMPLE}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={38}
                    outerRadius={60}
                    paddingAngle={4}
                  >
                    <Cell fill="#059669" />
                    <Cell fill={goldAccent} />
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="h-52 min-w-0 rounded-xl border border-[#E2DFD5] p-3 dark:border-[#1D375E]">
              <p className="mb-2 text-xs font-bold">Income Per Car (Bar)</p>
              <ResponsiveContainer width="100%" height="85%">
                <BarChart data={CAR_SAMPLE}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                  <XAxis dataKey="car" stroke={chartAxis} fontSize={10} />
                  <YAxis stroke={chartAxis} fontSize={11} width={44} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="income" fill={primaryStroke} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </Section>

        {/* 9. Motion Samples & Floating Nav + Expandable FAB Preview */}
        <Section
          title="9. Motion Samples & Floating Pill Nav + Expandable FAB Preview"
          subtitle="Transform + opacity animations (120-320ms), reduced-motion safe, gold glow for Fully Paid."
        >
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="min-h-[44px] rounded-xl border border-[#E2DFD5] bg-[#EFECE4] px-4 text-xs font-bold transition active:scale-[0.97] dark:border-[#1D375E] dark:bg-[#10294B]"
            >
              {expanded ? 'Collapse Details' : 'Expand Details (Smooth)'}
            </button>

            <button
              type="button"
              onClick={() => setPaidGlow((v) => !v)}
              className={`min-h-[44px] rounded-xl px-4 text-xs font-bold transition-all duration-300 active:scale-[0.97] ${
                paidGlow
                  ? 'bg-emerald-600 text-white shadow-[0_0_20px_rgba(212,162,76,0.55)] ring-2 ring-[#D4A24C]'
                  : 'border border-[#E2DFD5] bg-white text-[#0B1F3A] dark:border-[#1D375E] dark:bg-[#10294B] dark:text-slate-100'
              }`}
            >
              {paidGlow ? '★ Booking Fully Completed' : 'Toggle Fully Paid Gold Glow'}
            </button>
          </div>

          {expanded ? (
            <div className="rounded-xl border border-[#D4A24C]/40 bg-[#D4A24C]/10 p-3 text-xs transition-all duration-200">
              Collapsible extras panel (Driver, Toll, Parking, Night Halt, GST) animates cleanly without blocking taps.
            </div>
          ) : null}

          {/* Floating Pill Nav & Expandable FAB Sample */}
          <div className="relative rounded-2xl border border-dashed border-[#E2DFD5] bg-[#EFECE4]/50 p-4 dark:border-[#1D375E] dark:bg-[#08172D]">
            <p className="mb-3 text-xs font-semibold text-[#526075] dark:text-[#9EB0C9]">
              Floating Pill Bottom Bar (5 tabs) + Expandable + Booking FAB Preview
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="grid min-w-0 flex-1 grid-cols-5 gap-1 rounded-full border border-[#E2DFD5] bg-white/95 p-1.5 shadow-lg backdrop-blur-md dark:border-[#1D375E] dark:bg-[#0B1F3A]/95">
                {[
                  { label: 'Home', Icon: HomeIcon, active: true },
                  { label: 'Bookings', Icon: BookingsIcon, active: false },
                  { label: 'Calendar', Icon: CalendarIcon, active: false },
                  { label: 'Bills', Icon: WalletIcon, active: false, badge: true },
                  { label: 'More', Icon: MoreIcon, active: false },
                ].map(({ label, Icon, active, badge }) => (
                  <div
                    key={label}
                    className={`relative flex min-h-[44px] min-w-0 flex-col items-center justify-center rounded-full px-1 text-[10px] font-semibold transition ${
                      active
                        ? 'bg-[#0B1F3A] text-[#D4A24C] dark:bg-[#D4A24C] dark:text-[#061121]'
                        : 'text-[#526075] dark:text-[#9EB0C9]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="max-w-full truncate">{label}</span>
                    {badge ? (
                      <span className="absolute top-1.5 right-3 h-2 w-2 rounded-full bg-[#D4A24C]" />
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="relative">
                {fabOpen ? (
                  <div className="absolute right-0 bottom-14 z-10 w-44 space-y-1.5 rounded-2xl border border-[#E2DFD5] bg-white p-2 shadow-xl dark:border-[#1D375E] dark:bg-[#10294B]">
                    {['New booking', 'Add payment', 'Add vehicle'].map((act) => (
                      <button
                        key={act}
                        type="button"
                        onClick={() => {
                          setFabOpen(false);
                          setToastMsg(`Selected: ${act}`);
                        }}
                        className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-xs font-semibold hover:bg-[#EFECE4] dark:hover:bg-[#0B1F3A]"
                      >
                        <PlusIcon className="h-3.5 w-3.5 text-[#D4A24C]" />
                        <span>{act}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={() => setFabOpen((v) => !v)}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#0B1F3A] px-4 text-xs font-bold text-[#D4A24C] shadow-lg transition active:scale-[0.97] dark:bg-[#D4A24C] dark:text-[#061121]"
                >
                  <PlusIcon className="h-4 w-4" />
                  <span>+ Booking</span>
                </button>
              </div>
            </div>
          </div>
        </Section>
      </main>

      {/* Responsive Bottom Sheet Sample */}
      {sheetOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={sheetTitleId}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSheetOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#061121]/70 backdrop-blur-xs min-[840px]:items-center min-[840px]:p-4"
        >
          <div className="max-h-[90dvh] w-full rounded-t-3xl border border-[#E2DFD5] bg-white p-5 shadow-2xl min-[840px]:max-w-md min-[840px]:rounded-2xl dark:border-[#1D375E] dark:bg-[#0B1F3A]">
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300 min-[840px]:hidden dark:bg-[#24416B]" />
            <div className="flex items-center justify-between">
              <h3 id={sheetTitleId} className="text-base font-bold">
                Bottom Sheet (Phone) / Dialog (840px+)
              </h3>
              <button
                ref={closeSheetBtnRef}
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Close sheet"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-sm font-bold hover:bg-[#EFECE4] dark:hover:bg-[#10294B]"
              >
                <ArrowLeftIcon className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-sm text-[#526075] dark:text-[#9EB0C9]">
              Drag handle, max 90dvh, backdrop blur, Escape / back dismiss, and 44px touch targets.
            </p>
          </div>
        </div>
      ) : null}

      {/* Centered Dialog Sample */}
      {dialogOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={dialogTitleId}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDialogOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061121]/70 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E2DFD5] bg-white p-5 shadow-2xl dark:border-[#1D375E] dark:bg-[#0B1F3A]">
            <h3 id={dialogTitleId} className="text-base font-bold">
              Confirmation Dialog
            </h3>
            <p className="mt-1.5 text-sm text-[#526075] dark:text-[#9EB0C9]">
              Clean centered modal confirmation with clear primary and cancel actions.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setDialogOpen(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-[#E2DFD5] text-sm font-semibold dark:border-[#1D375E]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setDialogOpen(false);
                  setToastMsg('Confirmed!');
                }}
                className="min-h-[44px] flex-1 rounded-xl bg-[#0B1F3A] text-sm font-semibold text-white dark:bg-[#D4A24C] dark:text-[#061121]"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Toast Preview */}
      {toastMsg ? (
        <div
          role="status"
          className="fixed right-4 bottom-4 left-4 z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-2xl bg-[#0B1F3A] px-4 py-3 text-sm text-white shadow-xl dark:border dark:border-[#D4A24C]/40 dark:bg-[#10294B]"
        >
          <span className="font-medium">✓ {toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="min-h-[36px] rounded-lg px-2 text-xs font-bold text-[#D4A24C]"
          >
            Undo
          </button>
        </div>
      ) : null}
    </div>
  );
}
