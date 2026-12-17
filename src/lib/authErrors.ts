export type AuthCheckHintKey =
  | 'redirectUriMismatch'
  | 'redirectUrlBlocked'
  | 'providerDisabled'
  | 'googleTestUsers'
  | 'signupsDisabled'
  | 'invalidClient'
  | 'networkOrPaused'
  | 'profileTableMissing'
  | 'general';

export interface DiagnosedAuthError {
  hintKey: AuthCheckHintKey;
  rawMessage: string;
}

export function diagnoseAuthError(errorOrMessage: unknown): DiagnosedAuthError {
  const rawMessage =
    typeof errorOrMessage === 'string'
      ? errorOrMessage
      : errorOrMessage instanceof Error
        ? errorOrMessage.message
        : String(errorOrMessage ?? '');

  const msg = rawMessage.toLowerCase();

  if (msg.includes('signups not allowed') || msg.includes('signup_disabled')) {
    return { hintKey: 'signupsDisabled', rawMessage };
  }
  if (msg.includes('redirect_uri_mismatch')) {
    return { hintKey: 'redirectUriMismatch', rawMessage };
  }
  if (
    msg.includes('redirect_to') ||
    msg.includes('redirect url') ||
    (msg.includes('redirect') && msg.includes('not allowed')) ||
    msg.includes('invalid_request')
  ) {
    return { hintKey: 'redirectUrlBlocked', rawMessage };
  }
  if (
    msg.includes('provider is not enabled') ||
    msg.includes('unsupported provider')
  ) {
    return { hintKey: 'providerDisabled', rawMessage };
  }
  if (
    msg.includes('access_denied') ||
    msg.includes('org_internal') ||
    msg.includes('test user') ||
    msg.includes('403')
  ) {
    return { hintKey: 'googleTestUsers', rawMessage };
  }
  if (msg.includes('invalid_client') || msg.includes('unauthorized_client')) {
    return { hintKey: 'invalidClient', rawMessage };
  }
  if (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('fetch')
  ) {
    return { hintKey: 'networkOrPaused', rawMessage };
  }
  if (
    msg.includes('relation "public.profiles" does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('42p01')
  ) {
    return { hintKey: 'profileTableMissing', rawMessage };
  }

  return { hintKey: 'general', rawMessage };
}
