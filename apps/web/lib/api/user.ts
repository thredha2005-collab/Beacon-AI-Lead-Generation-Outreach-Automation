import { createServerClient } from '@/lib/supabase/server';
import { createBrowserClient } from '@/lib/supabase/client';
import type { UserProfile } from '@beacon/shared-types';

/**
 * Fetches the current authenticated user on the server side (Server Components, Route Handlers, Actions).
 */
export async function fetchCurrentUserServer(): Promise<UserProfile | null> {
  const supabase = await createServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return {
    id: user.id,
    email: user.email!,
    fullName: user.user_metadata?.full_name,
    createdAt: user.created_at,
  };
}

/**
 * Fetches the current authenticated user on the client side (Client Components).
 */
export async function fetchCurrentUserBrowser(): Promise<UserProfile | null> {
  const supabase = createBrowserClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return {
    id: user.id,
    email: user.email!,
    fullName: user.user_metadata?.full_name,
    createdAt: user.created_at,
  };
}
