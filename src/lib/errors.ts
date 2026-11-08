import { fmt, t } from '@/i18n';

type ErrLike = { message?: string; code?: string; status?: number; name?: string } | null | undefined;

/** Maps DB error codes (raised by RPC functions), auth errors and network errors to Slovak text. */
export function errorMessage(err: unknown): string {
  const e = err as ErrLike;
  const errors = t().errors as Record<string, string>;
  const msg = e?.message ?? '';
  if (!msg) return errors.generic;
  const [code, arg] = msg.split(':');
  if (code === 'field_required' || code === 'field_invalid') return fmt(errors[code], { field: arg ?? '' });
  if (errors[code]) return errors[code];
  if (/invalid login credentials/i.test(msg)) return errors.invalid_credentials;
  if (/already registered|already exists/i.test(msg)) return errors.user_exists;
  if (/password/i.test(msg) && /(weak|short|at least)/i.test(msg)) return errors.weak_password;
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return errors.network;
  if (/jwt|refresh token/i.test(msg)) return errors.not_authenticated;
  if (/row-level security/i.test(msg)) return errors.forbidden;
  return errors.generic;
}

/** Unwraps a supabase-js `{ data, error }` result, throwing on error. */
export function unwrap<T>(res: { data: T; error: unknown }): NonNullable<T> {
  if (res.error) throw res.error;
  return res.data as NonNullable<T>;
}
