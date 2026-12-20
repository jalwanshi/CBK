# SafarBook (Car Booking Manager v2)

A booking manager for a vehicle owner in India (example: one Ertiga in Bhiti, rented for weddings and trips). The owner is the only user type; customers do not log in.

The full product spec is in docs/SPEC.md. Work step-by-step on only the part the user asks for.

## Stack (do not change)
React, TypeScript, Vite, Tailwind CSS, React Router, @supabase/supabase-js, vite-plugin-pwa, Vitest (plus Recharts for dashboard charts). Free tiers only; never add a paid service or a new backend.

## Given files: use them, do not rewrite them
- supabase/schema.sql: the base database schema. Never edit or rewrite it. Version 2 additions live in supabase/migrations/002_v2.sql, which the user runs in the Supabase SQL Editor. If another schema change is truly needed later, ask first, then add a new file supabase/migrations/NNN_name.sql.
- src/lib/fare.ts and src/lib/fare.test.ts: the only place for fare, GST, and balance math. Never compute fares elsewhere. Never edit an existing test assertion to make it pass.

## Rules
- This folder is not empty. Never delete or overwrite the given files while scaffolding.
- Env vars: VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, in .env.local (gitignored). Never use a secret or service_role key in the app. Never commit keys.
- UI & Design System (strict):
  - Tokens only (`src/index.css` & `src/lib/themeTokens.ts`): use semantic CSS variables (`--bg`, `--surface`, `--surface-raised`, `--surface-sunken`, `--border`, `--text`, `--text-muted`, `--primary`, `--accent`, `--success`, `--warning`, `--danger`, `--info`, `--chart-1..6`) and layout tokens (`--topbar-height`, `--bottomnav-height`, `--stickybar-height`, `--page-px`, `--content-max-width`, `--input-height`, `--btn-height`); no hardcoded colors/radii/shadows in components. Default follows OS `System` (`System / Light / Dark`), applied pre-paint. Exception: printed/PDF bill (`#bill-sheet`) is always light on white paper.
  - Icons (`src/lib/iconMap.ts` + `src/components/Icon.tsx`): `lucide-react` single stroke (`1.9`, 20/24px) only via `<Icon>`. No emoji or mixed icon sets. Status always uses icon + color + label.
  - Motion (`motion/react` `LazyMotion` + `src/components/MotionPrimitives.tsx` + `src/lib/motionOnce.ts`): animate `transform` and `opacity` only (`120–320ms`), never scale the page root/shell/sheets, entrance animations (`AnimatedNumber`, stagger, chart draw) run once only per visit, honor `prefers-reduced-motion`, zero layout shift, no print animations.
  - Fixed Shell & Navigation (`src/components/AppShell.tsx`, `TopBar.tsx`, `PageContent.tsx`, `BottomNav.tsx`, `StickyActionBar.tsx`, `Page.tsx`, `src/lib/routeLayout.ts`): every app screen must use `<Page>` inside `<AppShell>` (`h-dvh`, CSS grid header / content / footer, `overflow: hidden`), with `<PageContent>` as the single scroll container (`overscroll-behavior: contain`, `scrollbar-gutter: stable`) and `dvh` instead of `vh`. Route config in `src/lib/routeLayout.ts` decides navigation level once: 5 main tabs show `<TopBar>` + `<BottomNav>` + FAB; detail/form screens show `<TopBar>` with Back button and hide `<BottomNav>`/`FAB`, placing actions in `<StickyActionBar>`. Responsive `320px–1920px+` & foldables, zero horizontal overflow, `BottomSheet` (`src/components/BottomSheet.tsx`, max `90dvh`, drag handle, back-button dismiss), `840–1199px` rail & centered dialog, `1200px+` sidebar. Touch targets `>= 44px` with `touch-action: manipulation`, and every `input`/`select`/`textarea` must have computed `font-size >= 16px`.
  - Hindi/English toggle with all UI text in `src/i18n/translations.ts`, Plus Jakarta Sans + Noto Sans Devanagari typography, `tabular-nums`, INR Indian grouping, dates `DD-MM-YYYY` / `DD MMM YYYY`, timezone `Asia/Kolkata`.
- Every screen has loading (skeleton), empty (icon + primary CTA) and error (retry) states.
- After each step: run `npm run build` and `npm test`, fix all failures, update PROGRESS.md (what is done, what is next, anything the user must do), then stop and wait.
- Talk to the user in simple Hinglish. End each step with exact things to test by hand.
