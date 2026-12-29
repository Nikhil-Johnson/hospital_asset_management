import { useNavigate } from "react-router-dom";
import { displayMessage } from "@/lib/display";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, User as AuthUser } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { DEMO_PASSWORD, HOSPITAL_CODE, HOSPITAL_NAME } from "@/lib/constants";
import { canAccessNav, type NavKey } from "@/config/navigation";
import type { UserRole, UserRow } from "@/types/bmamms";

export type AuthStatus = "loading" | "unauthenticated" | "authenticated" | "profile_missing";

export type AuthResult = {
  ok: boolean;
  message?: string;
  needsConfirmation?: boolean;
};

export type AuthContextValue = {
  status: AuthStatus;
  session: Session | null;
  authUser: AuthUser | null;
  appUser: UserRow | null;
  role: UserRole | null;
  hospitalId: string | null;
  departmentId: string | null;
  hospitalName: string;
  hospitalCode: string;
  demoLoginEnabled: boolean;
  notice: string | null;
  signInWithPassword: (email: string, password: string) => Promise<AuthResult>;
  signUpWithPassword: (email: string, password: string, fullName?: string) => Promise<AuthResult>;
  signInAsDemoRole: (email: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  refreshAppUser: () => Promise<void>;
  hasRole: (...roles: UserRole[]) => boolean;
  canAccess: (key: NavKey) => boolean;
};

type ProfileLookup =
  | { kind: "ok"; row: UserRow }
  | { kind: "missing" }
  | { kind: "conflict" }
  | { kind: "error"; message: string };

const AuthContext = createContext<AuthContextValue | null>(null);

function mapAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "Incorrect email or password.";
  if (m.includes("email not confirmed"))
    return "This email is not confirmed yet. Use a seeded demo account, or confirm the address in Supabase Auth.";
  if (m.includes("already registered")) return "An account already exists for this email. Sign in instead.";
  if (m.includes("password should be")) return "Password is too short (Supabase requires at least 6 characters).";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Wait a minute and try again.";
  if (m.includes("failed to fetch") || m.includes("networkerror"))
    return "Cannot reach Supabase. Check your connection and the Supabase address.";
  return displayMessage(message);
}

/**
 * Resolve public.users by email and claim it for this auth user when unlinked.
 * This is the Stage-2 bridge described in AGENTS.md §5.
 */
async function resolveProfile(email: string, authUserId: string): Promise<ProfileLookup> {
  const { data: existing, error: selectError } = await supabase
    .from("users")
    .select("*")
    .eq("email", email)
    .maybeSingle();

  if (selectError) return { kind: "error", message: selectError.message };
  if (!existing) return { kind: "missing" };
  if (existing.auth_user_id && existing.auth_user_id !== authUserId) return { kind: "conflict" };

  if (!existing.auth_user_id) {
    const { data: linked, error: updateError } = await supabase
      .from("users")
      .update({ auth_user_id: authUserId })
      .eq("user_id", existing.user_id)
      .is("auth_user_id", null)
      .select("*")
      .maybeSingle();

    if (linked) return { kind: "ok", row: linked };

    // The conditional update matched nothing: another tab/session linked it
    // first. Re-read and accept the winner instead of failing the login.
    const { data: retry, error: retryError } = await supabase
      .from("users")
      .select("*")
      .eq("email", email)
      .maybeSingle();

    if (retryError) return { kind: "error", message: retryError.message };
    if (retry) {
      if (retry.auth_user_id === authUserId) return { kind: "ok", row: retry };
      if (retry.auth_user_id) return { kind: "conflict" };
    }
    return { kind: "error", message: updateError?.message ?? "Could not link your profile." };
  }

  return { kind: "ok", row: existing };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [session, setSession] = useState<Session | null>(null);
  const [appUser, setProfile] = useState<UserRow | null>(null);
  const profileRef = useRef<UserRow | null>(null);
  const setAppUser = useCallback((profile: UserRow | null) => {
    profileRef.current = profile;
    setProfile(profile);
  }, []);
  const [notice, setNotice] = useState<string | null>(null);
  const requestRef = useRef(0);

  const applySession = useCallback(async (nextSession: Session | null, reuseProfile = false) => {
    const email = nextSession?.user.email?.trim().toLowerCase();
    const profile = profileRef.current;
    if (reuseProfile && nextSession && email && profile?.auth_user_id === nextSession.user.id
        && profile.email.trim().toLowerCase() === email) {
      // Supabase replays SIGNED_IN on visibility recovery. Keep the linked
      // profile and unchanged user, but always accept refreshed session tokens.
      setSession(previous => previous && JSON.stringify(previous.user) === JSON.stringify(nextSession.user)
        ? { ...nextSession, user: previous.user }
        : nextSession);
      return;
    }

    const requestId = ++requestRef.current;
    setSession(nextSession);

    if (!nextSession?.user) {
      setAppUser(null);
      setStatus("unauthenticated");
      return;
    }

    if (profile && (profile.auth_user_id !== nextSession.user.id || profile.email.toLowerCase() !== email)) {
      setAppUser(null);
      setStatus("loading");
    }
    if (!email) {
      setAppUser(null);
      setNotice("This login has no email address, so it cannot be matched to a BMAMMS profile.");
      setStatus("profile_missing");
      return;
    }

    const lookup = await resolveProfile(email, nextSession.user.id);
    if (requestId !== requestRef.current) return;

    if (lookup.kind === "ok") {
      setAppUser(lookup.row);
      setNotice(null);
      setStatus("authenticated");
      return;
    }

    setAppUser(null);
    setStatus("profile_missing");
    if (lookup.kind === "missing") {
      setNotice("No BMAMMS profile exists for this email yet. A hospital admin must add the user first.");
    } else if (lookup.kind === "conflict") {
      setNotice("This BMAMMS profile is already linked to a different login. Sign out and use the original account.");
    } else {
      setNotice(`Could not load your profile: ${displayMessage(lookup.message)}`);
    }
  }, [setAppUser]);

  useEffect(() => {
    let active = true;
    let receivedEvent = false;

    const { data: authListener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      receivedEvent = true;
      if (!active) return;
      // Defer so Supabase's auth lock is released before any data call.
      setTimeout(() => {
        if (active) {
          const replay = event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION";
          void applySession(nextSession, replay);
        }
      }, 0);
    });

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active && !receivedEvent) void applySession(data.session, true);
      })
      .catch(() => {
        if (!active || receivedEvent) return;
        setNotice("Could not restore the previous session.");
        setStatus("unauthenticated");
      });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [applySession]);

  const signInWithPassword = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    setNotice(null);
    const normalized = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signInWithPassword({ email: normalized, password });

    if (error) return { ok: false, message: mapAuthError(error.message) };
    if (!data.session) return { ok: false, message: "Sign-in returned no session. Try again." };

    const lookup = await resolveProfile(normalized, data.session.user.id);

    if (lookup.kind === "ok") {
      setSession(data.session);
      setAppUser(lookup.row);
      setStatus("authenticated");
      setNotice(null);
      return { ok: true };
    }

    await supabase.auth.signOut({ scope: "local" });
    setSession(null);
    setAppUser(null);
    setStatus("unauthenticated");

    if (lookup.kind === "missing") {
      return {
        ok: false,
        message: "Signed in, but no BMAMMS profile exists for this email. Ask an administrator to add you.",
      };
    }
    if (lookup.kind === "conflict") {
      return { ok: false, message: "This BMAMMS profile is already linked to another login." };
    }
    return { ok: false, message: `Could not link your profile: ${displayMessage(lookup.message)}` };
  }, [setAppUser]);

  const signUpWithPassword = useCallback(
    async (email: string, password: string, fullName?: string): Promise<AuthResult> => {
      setNotice(null);
      const normalized = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signUp({
        email: normalized,
        password,
        options: { data: fullName ? { full_name: fullName.trim() } : undefined },
      });

      if (error) return { ok: false, message: mapAuthError(error.message) };

      if (!data.session) {
        return {
          ok: true,
          needsConfirmation: true,
          message:
            "Account created. Confirm the email address from your inbox, then sign in. (Seeded demo accounts skip this step.)",
        };
      }

      const lookup = await resolveProfile(normalized, data.session.user.id);
      if (lookup.kind === "ok") {
        setSession(data.session);
        setAppUser(lookup.row);
        setStatus("authenticated");
        return { ok: true };
      }

      await supabase.auth.signOut({ scope: "local" });
      setSession(null);
      setStatus("unauthenticated");
      return {
        ok: false,
        message:
          "Auth account created, but there is no BMAMMS profile for this email. An administrator must provision the user first.",
      };
    },
    [setAppUser],
  );

  const signInAsDemoRole = useCallback(
    async (email: string): Promise<AuthResult> => {
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      return signInWithPassword(email, DEMO_PASSWORD);
    },
    [signInWithPassword],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    requestRef.current += 1;
    setSession(null);
    setAppUser(null);
    setNotice(null);
    setStatus("unauthenticated");
    navigate("/login", { replace: true, state: null });
  }, [navigate, setAppUser]);

  const authId = session?.user.id;
  const authEmail = session?.user.email;
  const refreshAppUser = useCallback(async () => {
    const email = authEmail?.trim().toLowerCase();
    if (!authId || !email) return;
    const requestId = ++requestRef.current;
    const lookup = await resolveProfile(email, authId);
    if (requestId !== requestRef.current) return;
    if (lookup.kind === "ok") {
      setAppUser(lookup.row);
      setStatus("authenticated");
    }
  }, [authId, authEmail, setAppUser]);

  const hasRole = useCallback(
    (...roles: UserRole[]) => {
      const currentRole = appUser?.role ?? null;
      return currentRole ? roles.includes(currentRole) : false;
    },
    [appUser],
  );

  const canAccess = useCallback((key: NavKey) => canAccessNav(appUser?.role ?? null, key), [appUser]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      authUser: session?.user ?? null,
      appUser,
      role: appUser?.role ?? null,
      hospitalId: appUser?.hospital_id ?? null,
      departmentId: appUser?.department_id ?? null,
      hospitalName: HOSPITAL_NAME,
      hospitalCode: HOSPITAL_CODE,
      demoLoginEnabled: import.meta.env.VITE_ENABLE_DEMO_LOGIN !== "false",
      notice,
      signInWithPassword,
      signUpWithPassword,
      signInAsDemoRole,
      signOut,
      refreshAppUser,
      hasRole,
      canAccess,
    }),
    [status, session, appUser, notice, signInWithPassword, signUpWithPassword, signInAsDemoRole, signOut, refreshAppUser, hasRole, canAccess],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth() must be used inside <AuthProvider>.");
  return context;
}
