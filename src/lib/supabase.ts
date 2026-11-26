import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY as string;
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

/** Throws on database errors so callers can use try/catch. */
export async function must<T = any>(q: PromiseLike<{ data: any; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(friendly(error.message));
  return data as T;
}
export const rpc = <T = any>(fn: string, args?: Record<string, unknown>) => must<T>(supabase.rpc(fn, args));

function friendly(m: string) {
  if (/duplicate key/i.test(m)) return 'That item already exists.';
  if (/row-level security|permission denied/i.test(m)) return 'You do not have permission to do this.';
  if (/violates check constraint/i.test(m)) return 'Some values are not valid. Check the form (links must start with https://).';
  if (/foreign key/i.test(m)) return 'This item is still in use, so it cannot be removed. Disable it instead.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'No internet connection.';
  return m;
}

/** Call an Edge Function and surface its error message. */
export async function api<T = any>(fn: 'auth-api' | 'admin-api', body: Record<string, unknown>): Promise<T> {
  const { data: s } = await supabase.auth.getSession();
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, ...(s.session ? { Authorization: `Bearer ${s.session.access_token}` } : {}) },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('No internet connection.');
  }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || 'Request failed. Please try again.');
  return out as T;
}
