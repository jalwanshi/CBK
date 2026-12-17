import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { CarIcon, PlusIcon } from '../components/Icons';
import { MediaUploadField } from '../components/MediaUploadField';
import { Modal } from '../components/Modal';
import { Page } from '../components/Page';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { diffDaysYmd } from '../lib/calendarUtils';
import { getDbErrorKind } from '../lib/dbErrors';
import { formatDateDDMMYYYY, formatINR, toISTDateInput } from '../lib/format';
import {
  removeMediaPaths,
  uploadCompressedMedia,
  type CompressedImageResult,
} from '../lib/media';
import { supabase } from '../lib/supabase';
import { useSignedMediaUrls } from '../lib/useSignedMedia';
import type { FuelType, Vehicle } from '../types/database';

const COLOR_SWATCHES = [
  '#2563eb',
  '#16a34a',
  '#dc2626',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#475569',
];

const FUEL_TYPES: FuelType[] = [
  'petrol',
  'diesel',
  'cng',
  'petrol_cng',
  'electric',
];

interface VehicleFormState {
  name: string;
  reg_number: string;
  fuel_type: FuelType;
  seats: string;
  color: string;
  per_km_rate: string;
  base_price: string;
  insurance_expiry: string;
  puc_expiry: string;
  permit_expiry: string;
}

function createInitialForm(existingCount: number, vehicle?: Vehicle | null): VehicleFormState {
  if (vehicle) {
    return {
      name: vehicle.name,
      reg_number: vehicle.reg_number,
      fuel_type: vehicle.fuel_type ?? 'diesel',
      seats: String(vehicle.seats),
      color: vehicle.color,
      per_km_rate: String(vehicle.per_km_rate),
      base_price: String(vehicle.base_price),
      insurance_expiry: vehicle.insurance_expiry ?? '',
      puc_expiry: vehicle.puc_expiry ?? '',
      permit_expiry: vehicle.permit_expiry ?? '',
    };
  }
  return {
    name: '',
    reg_number: '',
    fuel_type: 'diesel',
    seats: '7',
    color: COLOR_SWATCHES[existingCount % COLOR_SWATCHES.length],
    per_km_rate: '14',
    base_price: '0',
    insurance_expiry: '',
    puc_expiry: '',
    permit_expiry: '',
  };
}

export function VehiclesPage() {
  const { user } = useAuth();
  const { t } = usePreferences();

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [brokenPhotoIds, setBrokenPhotoIds] = useState<Record<string, boolean>>({});

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [form, setForm] = useState<VehicleFormState>(() => createInitialForm(0));
  const [pendingPhoto, setPendingPhoto] = useState<CompressedImageResult | null>(null);
  const [photoCleared, setPhotoCleared] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadVehicles = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase
        .from('vehicles')
        .select('*')
        .order('active', { ascending: false })
        .order('name', { ascending: true });

      if (fetchError) {
        setError(fetchError.message);
      } else {
        setVehicles((data ?? []) as Vehicle[]);
        setBrokenPhotoIds({});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVehicles();
  }, [loadVehicles]);

  const photoPaths = useMemo(
    () => vehicles.map((v) => v.photo_path),
    [vehicles],
  );
  const { signedUrls } = useSignedMediaUrls(photoPaths);

  const inactiveCount = useMemo(
    () => vehicles.filter((v) => !v.active).length,
    [vehicles],
  );

  const visibleVehicles = useMemo(
    () => (showInactive ? vehicles : vehicles.filter((v) => v.active)),
    [vehicles, showInactive],
  );

  function openNewModal() {
    setEditing(null);
    setForm(createInitialForm(vehicles.length));
    setPendingPhoto(null);
    setPhotoCleared(false);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(vehicle: Vehicle) {
    setEditing(vehicle);
    setForm(createInitialForm(vehicles.length, vehicle));
    setPendingPhoto(null);
    setPhotoCleared(false);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !user) return;
    setFormError(null);

    const name = form.name.trim();
    const regNumber = form.reg_number.trim().toUpperCase().replace(/\s+/g, '');
    const seats = Number(form.seats);
    const perKmRate = Number(form.per_km_rate || '0');
    const basePrice = Number(form.base_price || '0');

    if (!name) {
      setFormError(t.vehicles.validation.nameRequired);
      return;
    }
    if (!regNumber) {
      setFormError(t.vehicles.validation.regRequired);
      return;
    }
    if (!Number.isInteger(seats) || seats <= 0) {
      setFormError(t.vehicles.validation.seatsInvalid);
      return;
    }
    if (!Number.isFinite(perKmRate) || perKmRate < 0) {
      setFormError(t.vehicles.validation.rateInvalid);
      return;
    }
    if (!Number.isFinite(basePrice) || basePrice < 0) {
      setFormError(t.vehicles.validation.basePriceInvalid);
      return;
    }

    const oldPhotoPath = editing?.photo_path ?? null;
    let uploadedPhotoPath: string | null = null;

    setSaving(true);
    try {
      let nextPhotoPath: string | null = photoCleared ? null : oldPhotoPath;
      if (pendingPhoto) {
        const uploaded = await uploadCompressedMedia({
          userId: user.id,
          folder: 'vehicle',
          compressed: pendingPhoto,
        });
        uploadedPhotoPath = uploaded.path;
        nextPhotoPath = uploaded.path;
      }

      const payload = {
        name,
        reg_number: regNumber,
        fuel_type: form.fuel_type,
        photo_path: nextPhotoPath,
        seats,
        color: form.color || '#2563eb',
        per_km_rate: Math.round(perKmRate * 100) / 100,
        base_price: Math.round(basePrice * 100) / 100,
        insurance_expiry: form.insurance_expiry || null,
        puc_expiry: form.puc_expiry || null,
        permit_expiry: form.permit_expiry || null,
      };

      if (editing) {
        const { data, error: updateError } = await supabase
          .from('vehicles')
          .update(payload)
          .eq('id', editing.id)
          .select('*')
          .single<Vehicle>();

        if (updateError) {
          if (uploadedPhotoPath) {
            void removeMediaPaths([uploadedPhotoPath]);
          }
          setFormError(
            getDbErrorKind(updateError) === 'duplicate'
              ? t.vehicles.validation.duplicateReg
              : updateError.message,
          );
          return;
        }

        if (oldPhotoPath && (pendingPhoto || photoCleared)) {
          void removeMediaPaths([oldPhotoPath]);
        }
        setVehicles((prev) =>
          prev
            .map((v) => (v.id === data.id ? data : v))
            .sort(
              (a, b) =>
                Number(b.active) - Number(a.active) || a.name.localeCompare(b.name),
            ),
        );
      } else {
        const { data, error: insertError } = await supabase
          .from('vehicles')
          .insert({ ...payload, owner_id: user.id, active: true })
          .select('*')
          .single<Vehicle>();

        if (insertError) {
          if (uploadedPhotoPath) {
            void removeMediaPaths([uploadedPhotoPath]);
          }
          setFormError(
            getDbErrorKind(insertError) === 'duplicate'
              ? t.vehicles.validation.duplicateReg
              : insertError.message,
          );
          return;
        }
        setVehicles((prev) =>
          [...prev, data].sort(
            (a, b) =>
              Number(b.active) - Number(a.active) || a.name.localeCompare(b.name),
          ),
        );
      }

      setPendingPhoto(null);
      setPhotoCleared(false);
      setModalOpen(false);
    } catch (err) {
      if (uploadedPhotoPath) {
        void removeMediaPaths([uploadedPhotoPath]);
      }
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(vehicle: Vehicle) {
    if (!supabase) return;
    if (vehicle.active && !window.confirm(t.vehicles.deactivateConfirm)) {
      return;
    }
    setTogglingId(vehicle.id);
    setError(null);
    try {
      const { data, error: toggleError } = await supabase
        .from('vehicles')
        .update({ active: !vehicle.active })
        .eq('id', vehicle.id)
        .select('*')
        .single<Vehicle>();

      if (toggleError) {
        setError(toggleError.message);
      } else if (data) {
        setVehicles((prev) => prev.map((v) => (v.id === data.id ? data : v)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setTogglingId(null);
    }
  }

  const todayYmd = useMemo(() => toISTDateInput(), []);

  function renderDocDate(dateStr: string | null) {
    if (!dateStr) return formatDateDDMMYYYY(null);
    const days = diffDaysYmd(dateStr, todayYmd);
    const formatted = formatDateDDMMYYYY(dateStr);
    if (days > 30) return formatted;
    const badge =
      days < 0
        ? t.home.expiredAgo.replace('{days}', String(Math.abs(days)))
        : days === 0
          ? t.home.expiresToday
          : t.home.expiresIn.replace('{days}', String(days));
    return (
      <span className="inline-flex flex-col gap-0.5">
        <span>{formatted}</span>
        <span
          className={`inline-block w-fit rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
            days <= 0
              ? 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300'
              : 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200'
          }`}
        >
          {badge}
        </span>
      </span>
    );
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
      <span>{t.vehicles.addButton}</span>
    </button>
  );

  return (
    <Page
      title={t.vehicles.title}
      subtitle={t.vehicles.subtitle}
      backTo="/more"
      actions={topAddAction}
    >

      {inactiveCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.vehicles.deactivatedNote}
          </p>
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-[#0B1F3A] dark:border-[#1B355B] dark:bg-[#0B1F3A] dark:text-slate-200">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0B1F3A]"
            />
            <span>
              {t.vehicles.showInactive} ({inactiveCount})
            </span>
          </label>
        </div>
      ) : null}

      {loading ? (
        <LoadingState variant="vehicles" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadVehicles()} />
      ) : visibleVehicles.length === 0 ? (
        <EmptyState
          icon={<CarIcon className="h-7 w-7" />}
          title={t.vehicles.emptyTitle}
          description={t.vehicles.emptyDescription}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {visibleVehicles.map((vehicle) => {
            const signedPhoto = vehicle.photo_path
              ? signedUrls[vehicle.photo_path]
              : undefined;
            const showPhoto = Boolean(signedPhoto && !brokenPhotoIds[vehicle.id]);
            const fuelTypeKey: FuelType = vehicle.fuel_type ?? 'diesel';

            return (
              <article
                key={vehicle.id}
                className={`overflow-hidden rounded-[var(--card-radius)] border bg-[var(--surface)] transition ${
                  vehicle.active
                    ? 'border-[var(--border)]'
                    : 'border-[var(--border)] opacity-75'
                }`}
                style={{ boxShadow: 'var(--shadow-sm)' }}
              >
                {/* Vehicle Photo Banner */}
                <div
                  className="relative h-44 w-full overflow-hidden bg-[var(--surface-sunken)]"
                  style={
                    showPhoto
                      ? undefined
                      : {
                          background: `linear-gradient(135deg, ${vehicle.color}22 0%, ${vehicle.color}08 100%)`,
                        }
                  }
                >
                  <div
                    className="absolute inset-x-0 top-0 z-10 h-1.5"
                    style={{ backgroundColor: vehicle.color }}
                    aria-hidden="true"
                  />

                  {showPhoto ? (
                    <img
                      src={signedPhoto}
                      alt={vehicle.name}
                      loading="lazy"
                      onError={() =>
                        setBrokenPhotoIds((prev) => ({ ...prev, [vehicle.id]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-400 dark:text-slate-500">
                      <CarIcon
                        className="h-11 w-11"
                        style={{ color: vehicle.color }}
                      />
                      <span className="font-mono text-xs font-semibold tracking-wider text-slate-500 dark:text-slate-400">
                        {vehicle.reg_number}
                      </span>
                    </div>
                  )}

                  <div className="absolute right-2.5 bottom-2.5 left-2.5 flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-xs ${
                          fuelTypeKey === 'electric'
                            ? 'bg-emerald-600 text-white'
                            : fuelTypeKey === 'cng' || fuelTypeKey === 'petrol_cng'
                              ? 'bg-sky-600 text-white'
                              : fuelTypeKey === 'petrol'
                                ? 'bg-amber-600 text-white'
                                : 'bg-[#0B1F3A] text-[#D4A24C]'
                        }`}
                      >
                        <Icon
                          name={fuelTypeKey === 'electric' ? 'ev' : 'fuel'}
                          size={16}
                          className="h-3.5 w-3.5"
                        />
                        <span>{t.vehicles.fuelTypes[fuelTypeKey]}</span>
                      </span>
                      <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-medium text-slate-700 shadow-xs dark:bg-[#0B1F3A]/95 dark:text-slate-200">
                        {vehicle.seats} {t.common.seatsUnit}
                      </span>
                    </div>

                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-xs ${
                        vehicle.active
                          ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-[#071529]'
                          : 'bg-slate-700 text-white dark:bg-slate-600'
                      }`}
                    >
                      {vehicle.active ? t.common.active : t.common.inactive}
                    </span>
                  </div>
                </div>

                <div className="p-4">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      className="mt-1.5 h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-[var(--surface)]"
                      style={{ backgroundColor: vehicle.color }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <h2 className="break-words text-base leading-snug font-bold text-[var(--text)]">
                        {vehicle.name}
                      </h2>
                      <p className="font-mono text-sm font-medium text-[var(--text-muted)]">
                        {vehicle.reg_number}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[var(--surface-sunken)] p-3 text-sm tabular-nums">
                    <div>
                      <p className="text-xs text-[var(--text-muted)]">
                        {t.vehicles.perKmLabel}
                      </p>
                      <p className="font-semibold text-[var(--text)]">
                        {formatINR(Number(vehicle.per_km_rate))}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[var(--text-muted)]">
                        {t.vehicles.basePriceLabel}
                      </p>
                      <p className="font-semibold text-[var(--text)]">
                        {formatINR(Number(vehicle.base_price))}
                      </p>
                    </div>
                  </div>

                  {(vehicle.insurance_expiry ||
                    vehicle.puc_expiry ||
                    vehicle.permit_expiry) ? (
                    <dl className="mt-3 grid grid-cols-1 gap-2 text-xs min-[420px]:grid-cols-3">
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">
                          {t.vehicles.insuranceLabel}
                        </dt>
                        <dd className="font-medium text-slate-800 dark:text-slate-200">
                          {vehicle.active
                            ? renderDocDate(vehicle.insurance_expiry)
                            : formatDateDDMMYYYY(vehicle.insurance_expiry)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">
                          {t.vehicles.pucLabel}
                        </dt>
                        <dd className="font-medium text-slate-800 dark:text-slate-200">
                          {vehicle.active
                            ? renderDocDate(vehicle.puc_expiry)
                            : formatDateDDMMYYYY(vehicle.puc_expiry)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">
                          {t.vehicles.permitLabel}
                        </dt>
                        <dd className="font-medium text-slate-800 dark:text-slate-200">
                          {vehicle.active
                            ? renderDocDate(vehicle.permit_expiry)
                            : formatDateDDMMYYYY(vehicle.permit_expiry)}
                        </dd>
                      </div>
                    </dl>
                  ) : null}

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(vehicle)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-sm font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent)]"
                    >
                      {t.common.edit}
                    </button>
                    <button
                      type="button"
                      disabled={togglingId === vehicle.id}
                      onClick={() => void handleToggleActive(vehicle)}
                      className={`inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border px-3 text-sm font-semibold transition disabled:opacity-60 ${
                        vehicle.active
                          ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                      }`}
                    >
                      {vehicle.active
                        ? t.vehicles.deactivateButton
                        : t.vehicles.reactivateButton}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? t.vehicles.editTitle : t.vehicles.newTitle}
        onClose={() => setModalOpen(false)}
        size="full"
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

          <MediaUploadField
            label={t.vehicles.photoLabel}
            hint={t.vehicles.photoHint}
            savedSignedUrl={
              editing?.photo_path ? signedUrls[editing.photo_path] ?? null : null
            }
            hasSavedPath={Boolean(editing?.photo_path)}
            pendingFile={pendingPhoto}
            clearedSaved={photoCleared}
            maxDimension={1280}
            previewAspect="cover"
            onSelectPending={(res) => {
              setPendingPhoto(res);
              setPhotoCleared(false);
            }}
            onRemove={() => {
              setPendingPhoto(null);
              setPhotoCleared(true);
            }}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="v-name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {t.vehicles.nameLabel} *
              </label>
              <input
                id="v-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder={t.vehicles.namePlaceholder}
                className={inputClass}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="v-reg"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {t.vehicles.regLabel} *
              </label>
              <input
                id="v-reg"
                type="text"
                required
                value={form.reg_number}
                onChange={(e) =>
                  setForm((f) => ({ ...f, reg_number: e.target.value.toUpperCase() }))
                }
                placeholder={t.vehicles.regPlaceholder}
                className={`${inputClass} font-mono uppercase`}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="v-fuel"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {t.vehicles.fuelTypeLabel}
              </label>
              <select
                id="v-fuel"
                value={form.fuel_type}
                onChange={(e) =>
                  setForm((f) => ({ ...f, fuel_type: e.target.value as FuelType }))
                }
                className={inputClass}
              >
                {FUEL_TYPES.map((ft) => (
                  <option key={ft} value={ft}>
                    {t.vehicles.fuelTypes[ft]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="v-seats"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {t.vehicles.seatsLabel} *
              </label>
              <input
                id="v-seats"
                type="number"
                min={1}
                value={form.seats}
                onChange={(e) => setForm((f) => ({ ...f, seats: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="v-rate"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {t.vehicles.perKmLabel}
              </label>
              <input
                id="v-rate"
                type="number"
                min={0}
                step="0.5"
                value={form.per_km_rate}
                onChange={(e) =>
                  setForm((f) => ({ ...f, per_km_rate: e.target.value }))
                }
                className={inputClass}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="v-base"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {t.vehicles.basePriceLabel}
              </label>
              <input
                id="v-base"
                type="number"
                min={0}
                step="50"
                value={form.base_price}
                onChange={(e) =>
                  setForm((f) => ({ ...f, base_price: e.target.value }))
                }
                className={inputClass}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="v-color"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              {t.vehicles.colorLabel}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, color: swatch }))}
                  aria-label={swatch}
                  className={`h-11 w-11 rounded-xl border-2 transition ${
                    form.color.toLowerCase() === swatch.toLowerCase()
                      ? 'scale-105 border-[#0B1F3A] ring-2 ring-[#D4A24C] dark:border-white'
                      : 'border-transparent'
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
              <input
                id="v-color"
                type="color"
                value={form.color}
                onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
                className="h-11 w-14 cursor-pointer rounded-xl border border-slate-300 bg-white p-1 dark:border-[#24416B] dark:bg-[#071529]"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              {t.vehicles.documentsTitle}
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label
                  htmlFor="v-ins"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  {t.vehicles.insuranceLabel}
                </label>
                <input
                  id="v-ins"
                  type="date"
                  value={form.insurance_expiry}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, insurance_expiry: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="v-puc"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  {t.vehicles.pucLabel}
                </label>
                <input
                  id="v-puc"
                  type="date"
                  value={form.puc_expiry}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, puc_expiry: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="v-permit"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  {t.vehicles.permitLabel}
                </label>
                <input
                  id="v-permit"
                  type="date"
                  value={form.permit_expiry}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, permit_expiry: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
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
    </Page>
  );
}
