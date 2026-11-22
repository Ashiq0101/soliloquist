import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Server-side Supabase client.
 * In Next.js 15, cookies() is async and must be awaited.
 */
export async function createSupabaseServer() {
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
}

/**
 * Verifies the user from either the request's Authorization header (Bearer token)
 * OR from cookies. This ensures robust auth across all browsers and devices.
 */
export async function getAuthUser(req?: Request) {
  const supabase = await createSupabaseServer();

  // 1. Try Bearer token in Authorization header
  if (req) {
    const authHeader = req.headers.get("authorization") || req.headers.get("Authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      const { data: { user }, error } = await supabase.auth.getUser(token);
      if (user && !error) return { user, error: null };
    }
  }

  // 2. Fall back to cookie session
  const { data: { user }, error } = await supabase.auth.getUser();
  return { user, error };
}
