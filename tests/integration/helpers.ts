import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import type { Database } from '../../src/lib/database.types';

export type Client = SupabaseClient<Database>;

const url = () => {
  const u = process.env.VITE_SUPABASE_URL;
  if (!u) throw new Error('VITE_SUPABASE_URL missing – run `supabase start` and fill .env.local');
  return u;
};

export function anonClient(): Client {
  return createClient<Database>(url(), process.env.VITE_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function newUser(name: string): Promise<{ client: Client; id: string; email: string; password: string }> {
  const client = anonClient();
  const email = `${name.toLowerCase().replace(/\W/g, '')}-${randomUUID().slice(0, 8)}@test.odklik.local`;
  const password = `Test-${randomUUID()}`;
  const { data, error } = await client.auth.signUp({ email, password, options: { data: { full_name: name } } });
  if (error || !data.user) throw error ?? new Error('signup failed');
  return { client, id: data.user.id, email, password };
}

export async function signIn(email: string, password: string): Promise<Client> {
  const client = anonClient();
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return client;
}

export function must<R extends { data: unknown; error: { message: string } | null }>(res: R): NonNullable<R['data']> {
  if (res.error) throw new Error(res.error.message);
  return res.data as NonNullable<R['data']>;
}

export { randomUUID };
