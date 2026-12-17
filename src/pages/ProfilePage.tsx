import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LogoutIcon, UserIcon } from '../components/Icons';
import { MediaUploadField } from '../components/MediaUploadField';
import { Page } from '../components/Page';
import { ErrorState, LoadingState } from '../components/StateView';
import { StickyActionBar } from '../components/StickyActionBar';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { diagnoseAuthError } from '../lib/authErrors';
import {
  removeMediaPaths,
  uploadCompressedMedia,
  type CompressedImageResult,
} from '../lib/media';
import {
  isValidEmail,
  isValidUpiId,
  normalizeIndianPhone,
  parseGstRateInput,
} from '../lib/profileValidation';
import { useSignedMediaUrls } from '../lib/useSignedMedia';

export function ProfilePage() {
  const {
    user,
    profile,
    profileLoading,
    profileError,
    isProfileComplete,
    saveProfile,
    refreshProfile,
    signOut,
  } = useAuth();
  const { t } = usePreferences();
  const navigate = useNavigate();
  const location = useLocation();
  const isOnboardingRedirect = Boolean(
    (location.state as { onboarding?: boolean } | null)?.onboarding,
  );

  // Business & Owner
  const [businessName, setBusinessName] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [altPhone, setAltPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [garageLocation, setGarageLocation] = useState('');

  // Payment & Bank
  const [upiId, setUpiId] = useState('');
  const [bankDetails, setBankDetails] = useState('');

  // Branding & Bill Terms
  const [pendingLogo, setPendingLogo] = useState<CompressedImageResult | null>(null);
  const [logoCleared, setLogoCleared] = useState(false);
  const [pendingSignature, setPendingSignature] = useState<CompressedImageResult | null>(
    null,
  );
  const [signatureCleared, setSignatureCleared] = useState(false);
  const [billTerms, setBillTerms] = useState('');

  // GST Settings
  const [gstEnabled, setGstEnabled] = useState(false);
  const [gstin, setGstin] = useState('');
  const [gstRate, setGstRate] = useState('');
  const [sacCode, setSacCode] = useState('');

  // Booking & Invoice Settings (v3)
  const [allowMultiVehicle, setAllowMultiVehicle] = useState(false);
  const [bookingPrefix, setBookingPrefix] = useState('BK');
  const [invoicePrefix, setInvoicePrefix] = useState('ATT');

  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const mediaPaths = useMemo(
    () => [profile?.logo_path, profile?.signature_path],
    [profile?.logo_path, profile?.signature_path],
  );
  const { signedUrls } = useSignedMediaUrls(mediaPaths);

  useEffect(() => {
    const fallbackName =
      typeof user?.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name
        : typeof user?.user_metadata?.name === 'string'
          ? user.user_metadata.name
          : '';

    setBusinessName(profile?.business_name ?? '');
    setFullName(profile?.full_name ?? fallbackName);
    setPhone(profile?.phone ?? '');
    setAltPhone(profile?.alt_phone ?? '');
    setEmail(profile?.email ?? '');
    setAddress(profile?.address ?? '');
    setGarageLocation(profile?.garage_location ?? '');
    setUpiId(profile?.upi_id ?? '');
    setBankDetails(profile?.bank_details ?? '');
    setBillTerms(profile?.bill_terms ?? '');

    setPendingLogo(null);
    setLogoCleared(false);
    setPendingSignature(null);
    setSignatureCleared(false);

    const isGstOn = Boolean(profile?.gst_enabled);
    setGstEnabled(isGstOn);
    setGstin(profile?.gstin ?? '');
    const savedRate = profile?.gst_rate;
    // Never guess a rate: leave blank unless GST was already enabled or owner saved a positive rate
    setGstRate(
      savedRate != null && (isGstOn || Number(savedRate) > 0)
        ? String(savedRate)
        : '',
    );
    setSacCode(profile?.sac_code ?? '');
    setAllowMultiVehicle(Boolean(profile?.allow_multi_vehicle));
    setBookingPrefix(profile?.booking_prefix ?? 'BK');
    setInvoicePrefix(profile?.invoice_prefix ?? 'ATT');
  }, [profile, user]);

  if (!profileLoading && !profileError && isProfileComplete && isOnboardingRedirect) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setFormError(null);
    setSavedNotice(false);

    if (!businessName.trim()) {
      setFormError(t.profile.validation.businessNameRequired);
      return;
    }
    if (!fullName.trim()) {
      setFormError(t.profile.validation.fullNameRequired);
      return;
    }
    const cleanPhone = normalizeIndianPhone(phone);
    if (!cleanPhone) {
      setFormError(t.profile.validation.phoneInvalid);
      return;
    }

    let cleanAltPhone: string | null = null;
    if (altPhone.trim()) {
      cleanAltPhone = normalizeIndianPhone(altPhone);
      if (!cleanAltPhone) {
        setFormError(t.profile.validation.altPhoneInvalid);
        return;
      }
    }

    const cleanEmail = email.trim();
    if (cleanEmail && !isValidEmail(cleanEmail)) {
      setFormError(t.profile.validation.emailInvalid);
      return;
    }

    const cleanUpi = upiId.trim();
    if (cleanUpi && !isValidUpiId(cleanUpi)) {
      setFormError(t.profile.validation.upiInvalid);
      return;
    }

    let parsedGstRate = 0;
    if (gstEnabled) {
      const rateValue = parseGstRateInput(gstRate);
      if (rateValue === null) {
        setFormError(t.profile.validation.gstRateRequired);
        return;
      }
      parsedGstRate = rateValue;
    } else if (gstRate.trim()) {
      const rateValue = parseGstRateInput(gstRate);
      if (rateValue !== null) {
        parsedGstRate = rateValue;
      }
    }

    const wasOnboarding = !isProfileComplete;
    const oldLogoPath = profile?.logo_path ?? null;
    const oldSignaturePath = profile?.signature_path ?? null;
    const newlyUploadedPaths: string[] = [];

    setSaving(true);
    try {
      let nextLogoPath: string | null = logoCleared ? null : oldLogoPath;
      if (pendingLogo) {
        const uploaded = await uploadCompressedMedia({
          userId: user.id,
          folder: 'logo',
          compressed: pendingLogo,
        });
        newlyUploadedPaths.push(uploaded.path);
        nextLogoPath = uploaded.path;
      }

      let nextSignaturePath: string | null = signatureCleared
        ? null
        : oldSignaturePath;
      if (pendingSignature) {
        const uploaded = await uploadCompressedMedia({
          userId: user.id,
          folder: 'signature',
          compressed: pendingSignature,
        });
        newlyUploadedPaths.push(uploaded.path);
        nextSignaturePath = uploaded.path;
      }

      await saveProfile({
        business_name: businessName.trim(),
        full_name: fullName.trim(),
        phone: cleanPhone,
        alt_phone: cleanAltPhone,
        email: cleanEmail || null,
        address: address.trim() || null,
        garage_location: garageLocation.trim() || null,
        upi_id: cleanUpi || null,
        bank_details: bankDetails.trim() || null,
        bill_terms: billTerms.trim() || null,
        logo_path: nextLogoPath,
        signature_path: nextSignaturePath,
        gst_enabled: gstEnabled,
        gstin: gstin.trim() ? gstin.trim().toUpperCase() : null,
        gst_rate: parsedGstRate,
        sac_code: sacCode.trim() || null,
        allow_multi_vehicle: allowMultiVehicle,
        booking_prefix: bookingPrefix.trim().toUpperCase() || 'BK',
        invoice_prefix: invoicePrefix.trim().toUpperCase() || 'ATT',
      });

      const oldToRemove: string[] = [];
      if (oldLogoPath && (pendingLogo || logoCleared)) {
        oldToRemove.push(oldLogoPath);
      }
      if (oldSignaturePath && (pendingSignature || signatureCleared)) {
        oldToRemove.push(oldSignaturePath);
      }
      if (oldToRemove.length > 0) {
        void removeMediaPaths(oldToRemove);
      }

      setPhone(cleanPhone);
      if (cleanAltPhone) setAltPhone(cleanAltPhone);
      setPendingLogo(null);
      setLogoCleared(false);
      setPendingSignature(null);
      setSignatureCleared(false);
      setSavedNotice(true);

      if (wasOnboarding) {
        navigate('/', { replace: true });
      }
    } catch (err) {
      if (newlyUploadedPaths.length > 0) {
        void removeMediaPaths(newlyUploadedPaths);
      }
      const rawMessage = err instanceof Error ? err.message : String(err);
      const diagnosed = diagnoseAuthError(rawMessage);
      setFormError(
        diagnosed.hintKey === 'general'
          ? rawMessage
          : `${diagnosed.rawMessage} — ${t.auth.hints[diagnosed.hintKey]}`,
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    await signOut();
    navigate('/login', { replace: true });
  }

  const inputClass =
    'min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 text-base text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20';

  const textareaClass =
    'w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 py-2.5 text-base text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20';

  const sectionCardClass =
    'space-y-4 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)] shadow-[var(--shadow-sm)] sm:p-6';

  const profileStickyBar = !profileLoading && !profileError ? (
    <StickyActionBar>
      <button
        type="button"
        onClick={() => void handleLogout()}
        disabled={loggingOut}
        className="inline-flex min-h-[var(--btn-height)] items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-4 text-sm font-semibold text-[var(--text)] transition-transform active:scale-[0.98] disabled:opacity-60"
      >
        <LogoutIcon className="h-4 w-4" />
        <span>{loggingOut ? t.auth.loggingOut : t.auth.logout}</span>
      </button>

      <button
        type="submit"
        form="profile-form"
        disabled={saving}
        className="inline-flex min-h-[var(--btn-height)] flex-1 items-center justify-center rounded-xl bg-[var(--accent)] px-6 text-base font-bold text-[var(--on-accent)] transition-transform active:scale-[0.98] hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
      >
        {saving ? t.profile.savingButton : t.profile.saveButton}
      </button>
    </StickyActionBar>
  ) : undefined;

  const content = (() => {
    if (profileLoading) {
      return <LoadingState variant="profile" label={t.profile.loading} />;
    }
    if (profileError) {
      const diagnosed = diagnoseAuthError(profileError);
      return (
        <ErrorState
          message={`${profileError} — ${t.auth.hints[diagnosed.hintKey]}`}
          onRetry={() => void refreshProfile()}
        />
      );
    }

    return (
      <form
        id="profile-form"
        onSubmit={(e) => void handleSubmit(e)}
        noValidate
        className="space-y-5"
      >
        {/* Profile Header Card */}
        <div className="flex items-center gap-3.5 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-4 text-sm shadow-[var(--shadow-sm)]">
          {profile?.logo_path && signedUrls[profile.logo_path] ? (
            <img
              src={signedUrls[profile.logo_path]}
              alt={businessName || 'Logo'}
              width={48}
              height={48}
              className="h-12 w-12 shrink-0 rounded-2xl border border-[var(--border)] bg-white object-contain p-1"
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary)] text-[var(--on-primary)]">
              <UserIcon className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="break-words text-base leading-snug font-bold text-[var(--text)]">
              {businessName || t.appName}
            </p>
            <p className="break-words text-xs leading-snug text-[var(--text-muted)]">
              {user?.email ?? '—'}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {t.profile.requiredHint}
            </p>
          </div>
        </div>

        {formError ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
          >
            {formError}
          </div>
        ) : null}

        {savedNotice ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <span className="font-medium">{t.profile.savedMessage}</span>
            <Link to="/" className="font-semibold underline underline-offset-2">
              {t.profile.backToHome}
            </Link>
          </div>
        ) : null}

        {/* Section 1: Business & Owner Details */}
        <section className={sectionCardClass}>
          <h2 className="text-base font-bold text-[#0B1F3A] dark:text-slate-100">
            {t.profile.businessSectionTitle}
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="profile-business-name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {t.profile.businessNameLabel} *
              </label>
              <input
                id="profile-business-name"
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder={t.profile.businessNamePlaceholder}
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="profile-full-name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {t.profile.fullNameLabel} *
              </label>
              <input
                id="profile-full-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t.profile.fullNamePlaceholder}
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="profile-phone"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {t.profile.phoneLabel} *
              </label>
              <input
                id="profile-phone"
                type="tel"
                inputMode="numeric"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t.profile.phonePlaceholder}
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="profile-alt-phone"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {t.profile.altPhoneLabel}
              </label>
              <input
                id="profile-alt-phone"
                type="tel"
                inputMode="numeric"
                value={altPhone}
                onChange={(e) => setAltPhone(e.target.value)}
                placeholder={t.profile.altPhonePlaceholder}
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="profile-email"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {t.profile.emailLabel}
              </label>
              <input
                id="profile-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t.profile.emailPlaceholder}
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="profile-address"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {t.profile.addressLabel}
              </label>
              <textarea
                id="profile-address"
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={t.profile.addressPlaceholder}
                className={textareaClass}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="profile-garage-location"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {t.profile.garageLocationLabel}
              </label>
              <input
                id="profile-garage-location"
                type="text"
                value={garageLocation}
                onChange={(e) => setGarageLocation(e.target.value)}
                placeholder={t.profile.garageLocationPlaceholder}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* Section 2: Payment & Bank Details */}
        <section className={sectionCardClass}>
          <h2 className="text-base font-bold text-[#0B1F3A] dark:text-slate-100">
            {t.profile.paymentSectionTitle}
          </h2>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-upi-id"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              {t.profile.upiIdLabel}
            </label>
            <input
              id="profile-upi-id"
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder={t.profile.upiIdPlaceholder}
              className={inputClass}
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.profile.upiHint}
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-bank-details"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              {t.profile.bankDetailsLabel}
            </label>
            <textarea
              id="profile-bank-details"
              rows={3}
              value={bankDetails}
              onChange={(e) => setBankDetails(e.target.value)}
              placeholder={t.profile.bankDetailsPlaceholder}
              className={textareaClass}
            />
          </div>
        </section>

        {/* Section 3: Logo, Signature & Bill Terms */}
        <section className={sectionCardClass}>
          <h2 className="text-base font-bold text-[#0B1F3A] dark:text-slate-100">
            {t.profile.brandingSectionTitle}
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <MediaUploadField
              label={t.profile.logoLabel}
              hint={t.profile.logoHint}
              savedSignedUrl={
                profile?.logo_path ? signedUrls[profile.logo_path] ?? null : null
              }
              hasSavedPath={Boolean(profile?.logo_path)}
              pendingFile={pendingLogo}
              clearedSaved={logoCleared}
              maxDimension={800}
              preferTransparency
              onSelectPending={(res) => {
                setPendingLogo(res);
                setLogoCleared(false);
              }}
              onRemove={() => {
                setPendingLogo(null);
                setLogoCleared(true);
              }}
            />

            <MediaUploadField
              label={t.profile.signatureLabel}
              hint={t.profile.signatureHint}
              savedSignedUrl={
                profile?.signature_path
                  ? signedUrls[profile.signature_path] ?? null
                  : null
              }
              hasSavedPath={Boolean(profile?.signature_path)}
              pendingFile={pendingSignature}
              clearedSaved={signatureCleared}
              maxDimension={800}
              preferTransparency
              onSelectPending={(res) => {
                setPendingSignature(res);
                setSignatureCleared(false);
              }}
              onRemove={() => {
                setPendingSignature(null);
                setSignatureCleared(true);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-bill-terms"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              {t.profile.billTermsLabel}
            </label>
            <textarea
              id="profile-bill-terms"
              rows={3}
              value={billTerms}
              onChange={(e) => setBillTerms(e.target.value)}
              placeholder={t.profile.billTermsPlaceholder}
              className={textareaClass}
            />
          </div>
        </section>

        {/* Section 4: GST Settings */}
        <section className={sectionCardClass}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-slate-100">
                {t.profile.gstSectionTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.profile.gstSwitchLabel}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={gstEnabled}
              onClick={() => setGstEnabled((prev) => !prev)}
              className={`inline-flex min-h-[44px] items-center rounded-xl px-4 text-sm font-semibold transition ${
                gstEnabled
                  ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                  : 'border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]'
              }`}
            >
              {gstEnabled ? t.profile.gstSwitchOn : t.profile.gstSwitchOff}
            </button>
          </div>

          {gstEnabled ? (
            <div className="grid gap-4 pt-1 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="profile-gstin"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  {t.profile.gstinLabel}
                </label>
                <input
                  id="profile-gstin"
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder={t.profile.gstinPlaceholder}
                  className={`${inputClass} font-mono uppercase`}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-gst-rate"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  {t.profile.gstRateLabel} *
                </label>
                <input
                  id="profile-gst-rate"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  required
                  value={gstRate}
                  onChange={(e) => setGstRate(e.target.value)}
                  placeholder={t.profile.gstRatePlaceholder}
                  className={inputClass}
                />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.profile.gstRateHint}
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-sac"
                  className="block text-sm font-medium text-[var(--text)]"
                >
                  {t.profile.sacCodeLabel}
                </label>
                <input
                  id="profile-sac"
                  type="text"
                  value={sacCode}
                  onChange={(e) => setSacCode(e.target.value)}
                  placeholder={t.profile.sacCodePlaceholder}
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>
          ) : null}
        </section>

        {/* Booking & Numbering Prefixes */}
        <section className={sectionCardClass}>
          <h2 className="font-heading text-base font-bold text-[var(--text)]">
            {t.bookingV3.fields.bookingId} / {t.bill.billNoLabel}
          </h2>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-[var(--text-muted)]">
              Multi-Vehicle Bookings
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={allowMultiVehicle}
              onClick={() => setAllowMultiVehicle((prev) => !prev)}
              className={`inline-flex min-h-[44px] items-center rounded-xl px-4 text-sm font-semibold transition ${
                allowMultiVehicle
                  ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                  : 'border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]'
              }`}
            >
              {allowMultiVehicle ? t.profile.gstSwitchOn : t.profile.gstSwitchOff}
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="profile-booking-prefix"
                className="block text-sm font-medium text-[var(--text)]"
              >
                {t.bookingV3.fields.bookingId} Prefix
              </label>
              <input
                id="profile-booking-prefix"
                type="text"
                maxLength={8}
                value={bookingPrefix}
                onChange={(e) => setBookingPrefix(e.target.value.toUpperCase())}
                placeholder="BK"
                className={`${inputClass} font-mono uppercase`}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="profile-invoice-prefix"
                className="block text-sm font-medium text-[var(--text)]"
              >
                {t.bill.billNoLabel} Prefix
              </label>
              <input
                id="profile-invoice-prefix"
                type="text"
                maxLength={8}
                value={invoicePrefix}
                onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
                placeholder="ATT"
                className={`${inputClass} font-mono uppercase`}
              />
            </div>
          </div>
        </section>
      </form>
    );
  })();

  return (
    <Page
      title={isProfileComplete ? t.profile.title : t.profile.onboardingTitle}
      subtitle={
        isProfileComplete ? t.profile.editSubtitle : t.profile.onboardingSubtitle
      }
      backTo={isProfileComplete ? '/more' : null}
      stickyBar={profileStickyBar}
    >
      {content}
    </Page>
  );
}
