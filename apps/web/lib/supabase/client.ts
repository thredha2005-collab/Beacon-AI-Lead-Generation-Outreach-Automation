/* eslint-disable @typescript-eslint/no-explicit-any */
import { createBrowserClient as createSupabaseBrowserClient } from '@supabase/ssr';
import { MockSupabaseClient } from './mock-client';

export function createBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const isMockEnv = 
    !url || 
    !key || 
    url.includes('your-') || 
    url.includes('127.0.0.1') || 
    process.env.NEXT_PUBLIC_USE_MOCK_DB === 'true';

  if (isMockEnv) {
    return new MockSupabaseClient() as any;
  }

  try {
    return createSupabaseBrowserClient(url, key);
  } catch {
    return new MockSupabaseClient() as any;
  }
}
