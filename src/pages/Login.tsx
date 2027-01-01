import { TextField } from "@/components/ui/TextField";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { LoginShowcase } from "./LoginShowcase";
import "./login.css";
import { useAuth } from "@/context/AuthContext";
import { demoAccounts } from "@/lib/demoAccounts";
import { DEMO_PASSWORD } from "@/lib/constants";
import { Banner, Spinner } from "@/components/ui/Feedback";
import { initials } from "@/lib/format";

const inputClass =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-500 focus:border-clinical-800 disabled:bg-stone-50";

function DemoHospitalPicker({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    root.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <div
      className="relative ml-auto"
      ref={root}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) close();
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          if (!open) return setOpen(true);
          const options = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>("[aria-pressed]"),
          );
          const index = options.findIndex((option) => option === document.activeElement);
          const step = event.key === "ArrowDown" ? 1 : -1;
          options[(index + step + options.length) % options.length]?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={`Demo hospital, ${value}`}
        disabled={disabled}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-clinical-800 hover:bg-stone-100 aria-expanded:bg-(--tint)"
      >
        {value}
        <span aria-hidden className="font-normal underline underline-offset-2">
          Change
        </span>
      </button>
      {open && (
        <div
          id={id}
          role="group"
          aria-label="Demo hospital"
          className="nav-glass absolute top-full right-0 z-10 mt-1.5 w-40 p-1.5"
        >
          {["GMCH-01", "GMCH-02"].map((code) => (
            <button
              key={code}
              type="button"
              aria-pressed={value === code}
              onClick={() => {
                onChange(code);
                close();
              }}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-900/5 aria-pressed:bg-clinical-800/10 aria-pressed:text-clinical-900"
            >
              {code}
              {code === value && <Check aria-hidden className="size-4" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Login() {
  const [demoHospital, setDemoHospital] = useState("GMCH-01");
  const { signInWithPassword, signUpWithPassword, signInAsDemoRole, demoLoginEnabled } = useAuth();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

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

  const formBusy = busy !== null;

  return (
    <div className="login-page">
      <div className="login-panel">
        <div className="login-content">
          <h1 className="text-2xl font-semibold tracking-tight">
            {mode === "signin" ? "Sign in to BMAMMS" : "Create your account"}
          </h1>
          <p className="mt-1 text-sm leading-5 text-stone-600">
            {mode === "signin"
              ? "Use your hospital email and password."
              : "Your administrator must set up a matching hospital profile before you can access records."}
          </p>

          <div className="login-tabs grid grid-cols-2 gap-1 rounded-lg bg-stone-100 p-1">
            {(["signin", "signup"] as const).map((value) => (
              <button
                key={value}
                disabled={formBusy}
                aria-pressed={mode === value}
                type="button"
                onClick={() => {
                  setMode(value);
                  setError(null);
                  setInfo(null);
                }}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
                  mode === value
                    ? "bg-white text-clinical-800 shadow-sm"
                    : "text-stone-600 hover:bg-white/60 hover:text-stone-900"
                }`}
              >
                {value === "signin" ? "Sign in" : "Sign up"}
              </button>
            ))}
          </div>

          <form className="login-fields" onSubmit={(event) => void handleSubmit(event)}>
            <div className="fold name-field" aria-hidden={mode !== "signup"} inert={mode !== "signup"}>
              <div>
                <div key={mode}>
                  <label htmlFor="fullName" className="mb-1 block text-xs font-medium text-stone-700">
                    Full name
                  </label>
                  <TextField
                    rule="person"
                    key={mode}
                    id="fullName"
                    name="fullName"
                    value={fullName}
                    onValueChange={(draft) => setFullName(draft)}
                    placeholder="Your name"
                    autoComplete="name"
                    className={inputClass}
                    disabled={formBusy || mode !== "signup"}
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="email" className="mb-1 block text-xs font-medium text-stone-700">
                Hospital email
              </label>
              <TextField
                rule="email"
                key={mode}
                id="email"
                name="email"
                type="email"
                required
                value={email}
                onValueChange={setEmail}
                placeholder="name@gmch.example.org"
                autoComplete="email"
                className={inputClass}
                disabled={formBusy}
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-1 block text-xs font-medium text-stone-700">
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
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-clinical-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-clinical-900 disabled:cursor-not-allowed disabled:bg-clinical-800/60"
            >
              {busy === "form" && <Spinner />}
              {mode === "signin" ? "Sign in" : "Create account"}
            </button>
          </form>

          {demoLoginEnabled && (
            <section className="login-roles border-t border-stone-200">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="text-sm font-semibold tracking-tight">Quick Role Login</h2>
                <span className="text-xs text-stone-600">Password: {DEMO_PASSWORD}</span>
                <DemoHospitalPicker
                  value={demoHospital}
                  disabled={formBusy}
                  onChange={(code) => {
                    setDemoHospital(code);
                    setError(null);
                    setInfo(null);
                  }}
                />
              </div>
              <ul className="mt-2 grid grid-cols-2 gap-1.5">
                {demoAccounts(demoHospital).map((account) => (
                  <li key={account.email}>
                    <button
                      type="button"
                      onClick={() => void handleDemoLogin(account.email)}
                      disabled={formBusy}
                      className="flex h-full w-full items-center gap-2 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-left hover:border-clinical-800/40 hover:bg-(--tint) disabled:opacity-60"
                    >
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-(--tint) text-xs font-semibold text-clinical-800">
                        {busy === account.email ? <Spinner /> : initials(account.fullName)}
                      </span>
                      <span className="min-w-0 wrap-anywhere">
                        <span className="block text-xs font-semibold">{account.roleLabel}</span>
                        <span className="block text-[11px] leading-4 text-stone-600">
                          {account.fullName} &middot; {account.deptCode}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <LoginShowcase />
      </div>
    </div>
  );
}
