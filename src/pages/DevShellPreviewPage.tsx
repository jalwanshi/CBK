import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Page } from '../components/Page';
import { LoadingState } from '../components/StateView';
import { StickyActionBar } from '../components/StickyActionBar';

const SAMPLE_ITEMS = Array.from({ length: 18 }, (_, i) => i + 1);

/**
 * Dev-only harness rendered inside AppShell strictly in DEV builds so Playwright
 * can verify fixed TopBar/BottomNav rects across tabs, loading vs loaded parity,
 * single PageContent scrolling, BottomNav clearance, StickyActionBar, and >=16px inputs.
 */
export function DevShellPreviewPage() {
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const isDetail = pathname.endsWith('/detail');
  const isTab2 = pathname.endsWith('/tab2');
  const isLoading = searchParams.get('loading') === '1';

  if (isDetail) {
    return (
      <Page
        title="Shell Preview (Detail)"
        backTo="/dev-shell"
        stickyBar={
          <StickyActionBar>
            <Link
              to="/dev-shell"
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-4 text-sm font-semibold text-[var(--text)]"
            >
              Back to Tab
            </Link>
            <button
              type="button"
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[var(--primary)] px-5 text-sm font-bold text-[var(--on-primary)]"
            >
              Save Action
            </button>
          </StickyActionBar>
        }
      >
        <section className="space-y-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]">
          <h2 className="text-heading font-bold">16px Input Zoom Guard Check</h2>
          <input
            type="text"
            defaultValue="Small-utility class override test"
            className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-xs text-[var(--text)]"
          />
          <select
            aria-label="Test select"
            className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-sm text-[var(--text)]"
          >
            <option value="a">Option A</option>
            <option value="b">Option B</option>
          </select>
          <textarea
            rows={2}
            defaultValue="Textarea override test"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] p-3 text-xs text-[var(--text)]"
          />
        </section>

        {SAMPLE_ITEMS.map((num) => (
          <div
            key={num}
            data-shell-card
            className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)] text-sm font-medium text-[var(--text)]"
          >
            Detail scroll item #{num}
          </div>
        ))}
      </Page>
    );
  }

  return (
    <Page
      title={isTab2 ? 'Shell Preview (Tab 2)' : 'Shell Preview (Tab)'}
      actions={
        <Link
          to="/dev-shell/detail"
          className="inline-flex min-h-[40px] items-center rounded-xl bg-[var(--primary)] px-3 text-xs font-bold text-[var(--on-primary)]"
        >
          Open Detail
        </Link>
      }
    >
      {isLoading ? (
        <LoadingState variant="bookings" />
      ) : (
        <>
          <div className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]">
            <p className="text-body font-semibold text-[var(--text)]">
              {isTab2 ? 'AppShell Tab 2 Consistency' : 'AppShell Fixed Grid Harness (Tab View)'}
            </p>
            <p className="text-caption mt-1 text-[var(--text-muted)]">
              Verifies fixed TopBar + BottomNav rects and single PageContent scroll container.
            </p>
          </div>

          {SAMPLE_ITEMS.map((num) => (
            <div
              key={num}
              data-shell-card
              className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)] text-sm font-medium text-[var(--text)]"
            >
              Tab scroll item #{num}
            </div>
          ))}
        </>
      )}
    </Page>
  );
}
