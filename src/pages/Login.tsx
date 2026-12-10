import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import {
  BadgeCheck,
  Building2,
  HeartPulse,
  KeyRound,
  Layers,
  ShieldCheck,
  Stethoscope,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { DEMO_ACCOUNTS } from "@/lib/demoAccounts";
import { DEMO_PASSWORD, HOSPITAL_CODE, HOSPITAL_NAME } from "@/lib/constants";
import { Badge } from "@/components/ui/Badge";
import { Banner, FullPageLoader, Spinner } from "@/components/ui/Feedback";
import { initials } from "@/lib/format";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-clinical-500 focus:outline-none focus:ring-2 focus:ring-clinical-500/20 disabled:bg-slate-50";

export function Login() {
  const { status, signInWithPassword, signUpWithPassword, signInAsDemoRole, demoLoginEnabled } = useAuth();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from ?? "/dashboard";

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (status === "loading") return <FullPageLoader label="Connecting to Supabase…" />;
  if (status === "authenticated") return <Navigate to={redirectTo} replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInfo(null);
    setBusy("form");

    const result =
      mode === "signin"
        ? await signInWithPassword(email, password)
        : await signUpWithPassword(email, password, fullName);

    if (!result.ok) setError(result.message ?? "Something went wrong. Try again.");
    else if (result.message) setInfo(result.message);

    setBusy(null);
  }

  async function handleDemoLogin(accountEmail: string) {
    setError(null);
    setInfo(null);
    setBusy(accountEmail);
    const result = await signInAsDemoRole(accountEmail);
    if (!result.ok) setError(result.message ?? "Demo sign-in failed.");
    setBusy(null);
  }

  const formBusy = busy === "form";

  return (
    <div className="min-h-dvh bg-slate-100 lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Clinical brand panel */}
      <section className="relative hidden overflow-hidden bg-slate-900 px-10 py-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background:
              "radial-gradient(60% 60% at 20% 10%, rgba(13,148,136,0.55) 0%, transparent 60%), radial-gradient(50% 50% at 90% 80%, rgba(56,189,248,0.25) 0%, transparent 55%)",
          }}
          aria-hidden="true"
        />
        <div className="relative">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-clinical-600">
              <HeartPulse className="size-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-bold tracking-wide">BMAMMS</p>
              <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-clinical-300">
                {HOSPITAL_CODE} · Phase 1
              </p>
            </div>
          </div>

          <h1 className="mt-14 max-w-lg text-4xl font-semibold leading-tight">
            Every biomedical asset, accountable at every step.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
            Asset registry, preventive maintenance, breakdown calls, calibration and spares — connected to one
            hospital-scoped database with a full audit trail.
          </p>

          <ul className="mt-10 space-y-4 text-sm text-slate-200">
            <li className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-clinical-300" aria-hidden="true" />
              <span>
                Row-level security on all 23 tables — no hard deletes, append-only audit log.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Users className="mt-0.5 size-5 shrink-0 text-clinical-300" aria-hidden="true" />
              <span>Nine hospital roles from Super Admin to Department User, each with its own navigation.</span>
            </li>
            <li className="flex items-start gap-3">
              <Layers className="mt-0.5 size-5 shrink-0 text-clinical-300" aria-hidden="true" />
              <span>Trigger-owned PM schedules and a stock ledger that cannot drift from inventory.</span>
            </li>
          </ul>
        </div>

        <div className="relative flex items-center gap-2 text-xs text-slate-400">
          <Building2 className="size-4" aria-hidden="true" />
          {HOSPITAL_NAME} · {HOSPITAL_CODE}
        </div>
      </section>

      {/* Auth panel */}
      <section className="flex min-h-dvh flex-col justify-center px-4 py-10 sm:px-8">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <span className="grid size-10 place-items-center rounded-xl bg-clinical-600 text-white">
              <HeartPulse className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-base font-bold text-slate-900">BMAMMS</p>
              <p className="text-[11px] uppercase tracking-widest text-slate-500">
                {HOSPITAL_CODE} · {HOSPITAL_NAME}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-panel">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {mode === "signin" ? "Sign in to BMAMMS" : "Create your account"}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {mode === "signin"
                    ? "Use your hospital email, or pick a seeded role below."
                    : "New accounts need a matching hospital profile before data is visible."}
                </p>
              </div>
              <Badge tone="clinical">
                <KeyRound className="size-3" aria-hidden="true" />
                Supabase Auth
              </Badge>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              {(["signin", "signup"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setMode(value);
                    setError(null);
                    setInfo(null);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    mode === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {value === "signin" ? "Sign in" : "Sign up"}
                </button>
              ))}
            </div>

            <form className="mt-5 space-y-3" onSubmit={(event) => void handleSubmit(event)}>
              {mode === "signup" ? (
                <div>
                  <label htmlFor="fullName" className="mb-1 block text-xs font-medium text-slate-600">
                    Full name
                  </label>
                  <input
                    id="fullName"
                    name="fullName"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="Dr. Meera Joseph"
                    autoComplete="name"
                    className={inputClass}
                    disabled={formBusy}
                  />
                </div>
              ) : null}

              <div>
                <label htmlFor="email" className="mb-1 block text-xs font-medium text-slate-600">
                  Hospital email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@gmch.example.org"
                  autoComplete="email"
                  className={inputClass}
                  disabled={formBusy}
                />
              </div>

              <div>
                <label htmlFor="password" className="mb-1 block text-xs font-medium text-slate-600">
                  Password
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  className={inputClass}
                  disabled={formBusy}
                />
              </div>

              {error ? <Banner tone="danger">{error}</Banner> : null}
              {info ? <Banner tone="info">{info}</Banner> : null}

              <button
                type="submit"
                disabled={formBusy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-clinical-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-clinical-800 disabled:cursor-not-allowed disabled:bg-clinical-700/60"
              >
                {formBusy ? <Spinner /> : <BadgeCheck className="size-4" aria-hidden="true" />}
                {mode === "signin" ? "Sign in" : "Create account"}
              </button>
            </form>
          </div>

          {demoLoginEnabled ? (
            <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-panel">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Quick Role Login</h3>
                  <p className="text-[11px] text-slate-500">
                    Seeded hospital accounts — one click per role (Phase 1 QA &amp; presentation)
                  </p>
                </div>
                <Stethoscope className="size-4 shrink-0 text-clinical-600" aria-hidden="true" />
              </div>

              <ul className="scrollbar-slim mt-3 max-h-80 space-y-1.5 overflow-y-auto pr-1">
                {DEMO_ACCOUNTS.map((account) => (
                  <li key={account.email}>
                    <button
                      type="button"
                      onClick={() => void handleDemoLogin(account.email)}
                      disabled={busy !== null}
                      className="flex w-full items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-left transition hover:border-clinical-300 hover:bg-clinical-50/50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">
                        {initials(account.fullName)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-xs font-semibold text-slate-900">{account.roleLabel}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">
                            {account.deptCode}
                          </span>
                        </span>
                        <span className="block truncate text-[11px] text-slate-500">{account.fullName}</span>
                      </span>
                      {busy === account.email ? (
                        <Spinner />
                      ) : (
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-clinical-700">
                          Enter
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>

              <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                Shared demo password:{" "}
                <code className="rounded bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                  {DEMO_PASSWORD}
                </code>{" "}
                · provisioned by <code>003_auth_rls_bridge.sql</code>
              </p>
            </div>
          ) : null}

          <p className="mt-6 text-center text-[11px] text-slate-400">
            BMAMMS · {HOSPITAL_CODE} · Biomedical Asset &amp; Maintenance Management System
          </p>
        </div>
      </section>
    </div>
  );
}
