import { describe, expect, it } from 'vitest';
import { diagnoseAuthError } from './authErrors';

describe('diagnoseAuthError', () => {
  it('identifies Google redirect_uri_mismatch', () => {
    expect(diagnoseAuthError('Error 400: redirect_uri_mismatch').hintKey).toBe(
      'redirectUriMismatch',
    );
  });

  it('identifies Supabase blocked redirect URL', () => {
    expect(
      diagnoseAuthError('requested redirect_to is not allowed').hintKey,
    ).toBe('redirectUrlBlocked');
  });

  it('identifies disabled Google provider', () => {
    expect(
      diagnoseAuthError('Unsupported provider: provider is not enabled').hintKey,
    ).toBe('providerDisabled');
  });

  it('identifies Google test users / access_denied', () => {
    expect(diagnoseAuthError('access_denied: Access blocked').hintKey).toBe(
      'googleTestUsers',
    );
  });

  it('identifies disabled signups', () => {
    expect(
      diagnoseAuthError('Signups not allowed for this instance').hintKey,
    ).toBe('signupsDisabled');
  });

  it('identifies missing profiles table', () => {
    expect(
      diagnoseAuthError('relation "public.profiles" does not exist').hintKey,
    ).toBe('profileTableMissing');
  });
});

