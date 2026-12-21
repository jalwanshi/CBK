import { workspaceCopy } from '../i18n/translations';
import {useDecision} from '../components/useDecision';
import { DirectorySearch } from '../components/DirectorySearch';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { PlusIcon, RouteIcon } from '../components/Icons';
import { Modal } from '../components/Modal';
import { Page } from '../components/Page';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { formatINR } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { RouteItem } from '../types/database';

interface RouteFormState {
  from_place: string;
  to_place: string;
  one_way_price: string;
  round_trip_price: string;
}

const EMPTY_FORM: RouteFormState = {
  from_place: '',
  to_place: '',
  one_way_price: '',
  round_trip_price: '',
};

function parseOptionalPrice(raw: string): number | null | 'invalid' {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) return 'invalid';
  return Math.round(n * 100) / 100;
}

export function RoutesPage() {
  const {ask,decision}=useDecision();
  const { user } = useAuth();
  const { t, lang } = usePreferences();

  const [routes, setRoutes] = useState<RouteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RouteItem | null>(null);
  const [form, setForm] = useState<RouteFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadRoutes = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase
        .from('routes')
        .select('*')
        .order('from_place', { ascending: true })
        .order('to_place', { ascending: true });

      if (fetchError) {
        setError(fetchError.message);
      } else {
        setRoutes((data ?? []) as RouteItem[]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRoutes();
  }, [loadRoutes]);

  function openNewModal() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(route: RouteItem) {
    setEditing(route);
    setForm({
      from_place: route.from_place,
      to_place: route.to_place,
      one_way_price: route.one_way_price != null ? String(route.one_way_price) : '',
      round_trip_price:
        route.round_trip_price != null ? String(route.round_trip_price) : '',
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !user) return;
    setFormError(null);

    const fromPlace = form.from_place.trim();
    const toPlace = form.to_place.trim();
    const oneWay = parseOptionalPrice(form.one_way_price);
    const roundTrip = parseOptionalPrice(form.round_trip_price);

    if (!fromPlace) {
      setFormError(t.routes.validation.fromRequired);
      return;
    }
    if (!toPlace) {
      setFormError(t.routes.validation.toRequired);
      return;
    }
    if (oneWay === 'invalid' || roundTrip === 'invalid') {
      setFormError(t.routes.validation.priceInvalid);
      return;
    }
    if (oneWay === null && roundTrip === null) {
      setFormError(t.routes.validation.priceRequired);
      return;
    }

    const payload = {
      from_place: fromPlace,
      to_place: toPlace,
      one_way_price: oneWay,
      round_trip_price: roundTrip,
    };

    setSaving(true);
    try {
      if (editing) {
        const { data, error: updateError } = await supabase
          .from('routes')
          .update(payload)
          .eq('id', editing.id)
          .select('*')
          .single<RouteItem>();

        if (updateError) {
          setFormError(updateError.message);
          return;
        }
        setRoutes((prev) =>
          prev
            .map((r) => (r.id === data.id ? data : r))
            .sort((a, b) =>
              `${a.from_place}-${a.to_place}`.localeCompare(
                `${b.from_place}-${b.to_place}`,
              ),
            ),
        );
      } else {
        const { data, error: insertError } = await supabase
          .from('routes')
          .insert({ ...payload, owner_id: user.id })
          .select('*')
          .single<RouteItem>();

        if (insertError) {
          setFormError(insertError.message);
          return;
        }
        setRoutes((prev) =>
          [...prev, data].sort((a, b) =>
            `${a.from_place}-${a.to_place}`.localeCompare(
              `${b.from_place}-${b.to_place}`,
            ),
          ),
        );
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(route: RouteItem) {
    if (!supabase || !await ask(t.routes.deleteConfirm+'\n'+route.from_place+' → '+route.to_place,t.common.delete,true)) return;
    setDeletingId(route.id);
    setError(null);
    try {
      const { error: deleteError } = await supabase
        .from('routes')
        .delete()
        .eq('id', route.id);

      if (deleteError) {
        setError(deleteError.message);
      } else {
        setRoutes((prev) => prev.filter((r) => r.id !== route.id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeletingId(null);
    }
  }

  const inputClass =
    'min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20';

  const topAddAction = (
    <button
      type="button"
      onClick={openNewModal}
      className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-xs font-bold text-[var(--on-primary)] transition-transform active:scale-[0.98] hover:bg-[var(--primary-hover)]"
    >
      <PlusIcon className="h-4 w-4" />
      <span>{t.routes.addButton}</span>
    </button>
  );

  const [query,setQuery]=useState('')
  const normal=(v:string)=>v.toLowerCase().replace(/[-\s]+/g,'')
  const matches=routes.filter(v=>normal([v.from_place,v.to_place].join(' ')).includes(normal(query)))
  const hint=workspaceCopy[lang].route;
  return (
    <Page
      title={t.routes.title}
      className="inventory52"
      backTo="/more"
      actions={topAddAction}
    >

      {!loading && !error && routes.length>0 && <DirectorySearch label={t.routes.title} hint={hint} change={setQuery} value={query} count={matches.length} total={routes.length}/>}
      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadRoutes()} />
      ) : routes.length === 0 ? (
        <EmptyState
          icon={<RouteIcon className="h-7 w-7" />}
          title={t.routes.emptyTitle}
          description={t.routes.emptyDescription} actionLabel={t.routes.addButton} onAction={openNewModal}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {matches.map((route) => (
            <article
              key={route.id}
              className="flex flex-col justify-between rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]"
              style={{ boxShadow: 'var(--shadow-sm)' }}
            >
              <div>
                <h2 className="text-base font-bold text-[var(--text)]">
                  <span className="legs52"><span>{route.from_place}</span><span>{route.to_place}</span></span>
                </h2>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[var(--surface-sunken)] p-3 text-sm tabular-nums">
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">
                      {t.routes.oneWayShort}
                    </p>
                    <p className="font-semibold text-[var(--text)]">
                      {route.one_way_price != null
                        ? formatINR(Number(route.one_way_price))
                        : t.common.notSet}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">
                      {t.routes.roundTripShort}
                    </p>
                    <p className="font-semibold text-[var(--text)]">
                      {route.round_trip_price != null
                        ? formatINR(Number(route.round_trip_price))
                        : t.common.notSet}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(route)}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-sm font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent)]"
                >
                  {t.common.edit}
                </button>
                <button
                  type="button"
                  disabled={deletingId === route.id}
                  onClick={() => void handleDelete(route)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-4 text-sm font-semibold text-[var(--danger)] disabled:opacity-60"
                >
                  {t.common.delete}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? t.routes.editTitle : t.routes.newTitle}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
            >
              {formError}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="r-from"
                className="block text-sm font-medium text-[var(--text)]"
              >
                {t.routes.fromLabel} *
              </label>
              <input
                id="r-from"
                type="text"
                required
                value={form.from_place}
                onChange={(e) =>
                  setForm((f) => ({ ...f, from_place: e.target.value }))
                }
                placeholder={t.routes.fromPlaceholder}
                className={inputClass}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="r-to"
                className="block text-sm font-medium text-[var(--text)]"
              >
                {t.routes.toLabel} *
              </label>
              <input
                id="r-to"
                type="text"
                required
                value={form.to_place}
                onChange={(e) => setForm((f) => ({ ...f, to_place: e.target.value }))}
                placeholder={t.routes.toPlaceholder}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="r-oneway"
                className="block text-sm font-medium text-[var(--text)]"
              >
                {t.routes.oneWayLabel}
              </label>
              <input
                id="r-oneway"
                type="number"
                min={0}
                step="50"
                value={form.one_way_price}
                onChange={(e) =>
                  setForm((f) => ({ ...f, one_way_price: e.target.value }))
                }
                placeholder="4000"
                className={inputClass}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="r-roundtrip"
                className="block text-sm font-medium text-[var(--text)]"
              >
                {t.routes.roundTripLabel}
              </label>
              <input
                id="r-roundtrip"
                type="number"
                min={0}
                step="50"
                value={form.round_trip_price}
                onChange={(e) =>
                  setForm((f) => ({ ...f, round_trip_price: e.target.value }))
                }
                placeholder="7500"
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-4 text-sm font-semibold text-[var(--text)]"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-sm font-bold text-[var(--on-primary)] disabled:opacity-60"
            >
              {saving ? t.common.saving : t.common.save}
            </button>
          </div>
        </form>
      </Modal>
    {decision}
    </Page>
  );
}

