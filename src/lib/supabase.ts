import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { env } from "@/lib/env";

/**
 * Single browser client for the whole app. Uses the publishable (anon) key only —
 * never a service-role key. RLS is the security boundary.
 */
export const supabase = createClient<Database>(env.supabaseUrl, env.supabaseKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: "bmamms.auth.session",
  },
});

export type SupabaseClient = typeof supabase;

/** Fail before sending an operational request from a missing or composite scope. */
export function workspaceId(id: string | null) {
  if (!id || id === "ALL") throw new Error("Select a hospital first.");
  return id;
}
