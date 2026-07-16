/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerClient as createSupabaseServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { MockSupabaseClient } from './mock-client';

export async function createServerClient() {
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

  const cookieStore = await cookies();

  try {
    return createSupabaseServerClient(
      url!,
      key!,
      {
        cookies: {
          get(name: string) {
            return cookieStore.get(name)?.value;
          },
          set(name: string, value: string, options: CookieOptions) {
            try {
              cookieStore.set({ name, value, ...options });
            } catch {
              // Ignore if component context blocks cookie setting
            }
          },
          remove(name: string, options: CookieOptions) {
            try {
              cookieStore.delete({ name, ...options });
            } catch {
              // Ignore if component context blocks cookie setting
            }
          },
        },
      }
    );
  } catch {
    return new MockSupabaseClient() as any;
  }
}
