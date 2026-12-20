import {stopPush} from '../lib/webPush'
import {checkReset,setVaultOwner} from '../lib/localVault';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isMissingSchemaError } from '../lib/bookingPersistence';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  isProfileFetchPending,
  isProfileReady as checkProfileReady,
} from '../lib/profileValidation';
import type { Profile, ProfileInput } from '../types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  authLoading: boolean;
  profileLoading: boolean;
  isProfileComplete: boolean;
  authError: string | null;
  profileError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  saveProfile: (input: ProfileInput) => Promise<Profile>;
  refreshProfile: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function extractOAuthCallbackError(): string | null {
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const hashRaw = window.location.hash.startsWith('#')
      ? window.location.hash.slice(1)
      : window.location.hash;
    const hashParams = new URLSearchParams(hashRaw);

    const err =
      searchParams.get('error') ??
      hashParams.get('error') ??
      searchParams.get('error_code') ??
      hashParams.get('error_code');
    const desc =
      searchParams.get('error_description') ?? hashParams.get('error_description');

    if (err || desc) {
      window.history.replaceState({}, '', window.location.pathname);
      return [err, desc].filter(Boolean).join(': ');
    }
  } catch {
    // Ignore URL parsing errors
  }
  return null;
}

export function isProfileReady(profile: Profile | null): boolean {
  return checkProfileReady(profile);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [isFetchingProfile, setIsFetchingProfile] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(() =>
    extractOAuthCallbackError(),
  );
  const [profileError, setProfileError] = useState<string | null>(null);

  const fetchProfileForUser = useCallback(async (userId: string) => {
    if (!supabase) return;
    setIsFetchingProfile(true);
    setProfileError(null);
    try {
      if(navigator.onLine){
        const result=await supabase.rpc('reset_epoch_v8')
        if(!result.error) await checkReset(userId,result.data)
      }
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle<Profile>();

      if (error) {
        setProfileError(error.message);
        setProfile(null);
      } else {
        setProfile(data ?? null);
      }
      setLoadedUserId(userId);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : String(err));
      setProfile(null);
      setLoadedUserId(userId);
    } finally {
      setIsFetchingProfile(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    let active = true;

    // Prevent infinite splash screen if getSession() stalls on offline token refresh
    const sessionTimeout = window.setTimeout(() => {
      if (active) setAuthLoading(false);
    }, 6000);

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        window.clearTimeout(sessionTimeout);
        if (error) {
          setAuthError(error.message);
        }
        setVaultOwner(data.session?.user.id??null);
        setSession(data.session ?? null);
        setAuthLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        window.clearTimeout(sessionTimeout);
        setAuthError(err instanceof Error ? err.message : String(err));
        setAuthLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      window.clearTimeout(sessionTimeout);
      setVaultOwner(nextSession?.user.id??null);
      setSession(nextSession ?? null);
      setAuthLoading(false);
    });

    return () => {
      active = false;
      window.clearTimeout(sessionTimeout);
      subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user?.id ?? null;

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setLoadedUserId(null);
      setProfileError(null);
      setIsFetchingProfile(false);
      return;
    }
    void fetchProfileForUser(userId);
  }, [userId, fetchProfileForUser]);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) return;
    setAuthError(null);
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });
    if (error) {
      setAuthError(error.message);
      throw error;
    }
    if (!data?.url) {
      const msg = 'No OAuth redirect URL returned by Supabase';
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    setAuthError(null);
    await stopPush().catch(()=>{})
    const { error } = await supabase.auth.signOut();
    setVaultOwner(null);
    setSession(null);
    setProfile(null);
    setLoadedUserId(null);
    setIsFetchingProfile(false);
    setProfileError(null);
    if (error) {
      setAuthError(error.message);
    }
  }, []);

  const saveProfile = useCallback(
    async (input: ProfileInput): Promise<Profile> => {
      if (!supabase || !session?.user) {
        throw new Error('Not signed in');
      }
      const gstEnabled = Boolean(input.gst_enabled);
      const gstRateNum = Number(input.gst_rate ?? 0);
      const safeGstRate = Number.isFinite(gstRateNum)
        ? Math.round(Math.min(100, Math.max(0, gstRateNum)) * 100) / 100
        : 0;

      const payload = {
        id: session.user.id,
        full_name: input.full_name.trim(),
        phone: input.phone.trim(),
        business_name: input.business_name.trim(),
        garage_location: input.garage_location?.trim() || null,
        upi_id: input.upi_id?.trim() ? input.upi_id.trim() : null,
        email: input.email?.trim() ? input.email.trim() : null,
        alt_phone: input.alt_phone?.trim() ? input.alt_phone.trim() : null,
        address: input.address?.trim() ? input.address.trim() : null,
        bank_details: input.bank_details?.trim() ? input.bank_details.trim() : null,
        bill_terms: input.bill_terms?.trim() ? input.bill_terms.trim() : null,
        logo_path: input.logo_path ?? null,
        signature_path: input.signature_path ?? null,
        gst_enabled: gstEnabled,
        gstin: input.gstin?.trim() ? input.gstin.trim().toUpperCase() : null,
        gst_rate: safeGstRate,
        sac_code: input.sac_code?.trim() ? input.sac_code.trim() : null,
      };
      const v3Payload = {
        ...payload,
        allow_multi_vehicle: Boolean(input.allow_multi_vehicle),
        booking_prefix: input.booking_prefix?.trim()
          ? input.booking_prefix.trim().toUpperCase()
          : 'BK',
        invoice_prefix: input.invoice_prefix?.trim()
          ? input.invoice_prefix.trim().toUpperCase()
          : 'ATT',
      };
      let { data, error } = await supabase
        .from('profiles')
        .upsert(v3Payload, { onConflict: 'id' })
        .select('*')
        .single<Profile>();

      if (error && isMissingSchemaError(error)) {
        const retry = await supabase
          .from('profiles')
          .upsert(payload, { onConflict: 'id' })
          .select('*')
          .single<Profile>();
        data = retry.data;
        error = retry.error;
      }

      if (error || !data) {
        throw new Error(error?.message ?? 'Failed to save profile');
      }
      setProfile(data);
      setLoadedUserId(data.id);
      setProfileError(null);
      return data;
    },
    [session],
  );

  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    await fetchProfileForUser(userId);
  }, [userId, fetchProfileForUser]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const profileLoading = isProfileFetchPending(
    userId,
    loadedUserId,
    isFetchingProfile,
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      authLoading,
      profileLoading,
      isProfileComplete: isProfileReady(profile),
      authError,
      profileError,
      signInWithGoogle,
      signOut,
      saveProfile,
      refreshProfile,
      clearAuthError,
    }),
    [
      session,
      profile,
      authLoading,
      profileLoading,
      authError,
      profileError,
      signInWithGoogle,
      signOut,
      saveProfile,
      refreshProfile,
      clearAuthError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

