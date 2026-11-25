import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Standard Supabase Admin Client using service key.
 * Used for database queries and token verification in any environment without cookies.
 */
export function getAdminClient() {
  return createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_KEY!
  );
}

/**
 * Server-side Supabase client for cookie-based SSR.
 */
export async function createSupabaseServer() {
  try {
    const cookieStore = await cookies();
    return createServerClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet: Array<{ name: string; value: string; options?: any }>) {
            try {
              cookiesToSet.forEach(({ name, value, options }) =>
                cookieStore.set(name, value, options)
              );
            } catch {
              // Server Component — read-only cookies
            }
          },
        },
      }
    );
  } catch {
    return getAdminClient() as any;
  }
}

/**
 * Authenticates the user.
 * 1. Checks Authorization: Bearer <token> header FIRST (robust, works in all environments)
 * 2. Falls back to cookies() if no header provided
 */
export async function getAuthUser(req?: Request) {
  // 1. Try Bearer token in Authorization header FIRST
  if (req) {
    const authHeader = req.headers.get("authorization") || req.headers.get("Authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token) {
        const admin = getAdminClient();
        const { data: { user }, error } = await admin.auth.getUser(token);
        if (user && !error) return { user, error: null };
      }
    }
  }

  // 2. Fall back to cookie session
  try {
    const supabase = await createSupabaseServer();
    const { data: { user }, error } = await supabase.auth.getUser();
    return { user, error };
  } catch (err: any) {
    return { user: null, error: err };
  }
}
