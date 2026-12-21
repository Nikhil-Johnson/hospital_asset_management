import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import {
  BadgeCheck,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  PackageSearch,
  Wrench,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { DEMO_ACCOUNTS } from "@/lib/demoAccounts";
import { DEMO_PASSWORD, HOSPITAL_CODE, HOSPITAL_NAME } from "@/lib/constants";
import { Banner, FullPageLoader, Spinner } from "@/components/ui/Feedback";
import { initials } from "@/lib/format";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-clinical-500 focus:outline-none focus:ring-2 focus:ring-clinical-500/20 disabled:bg-slate-50";

const INFO_SLIDES = [
  {
    title: "Central Asset & QR Registry",
    text: "Track medical equipment from purchase order to installation, warranty, AMC/CMC contracts, and printable QR labels.",
    image: "/images/slide-registry.jpg",
    icon: PackageSearch,
  },
  {
    title: "Preventive Maintenance & Calibration",
    text: "Stay ahead of risk-based PM schedules, calibration due dates, and digital audit documentation.",
    image: "/images/slide-pm.jpg",
    icon: CalendarCheck2,
  },
  {
    title: "Breakdown Calls & Spares",
    text: "Log ward service calls quickly, manage vendor gate passes, and track biomedical spare parts in real time.",
    image: "/images/slide-spares.jpg",
    icon: Wrench,
  },
] as const;

/* Soft slate ambience so the outer #121822 page reads as depth, not flat black. */
const ambientOverlay: React.CSSProperties = {
  backgroundImage:
    "radial-gradient(58% 52% at 8% 0%, rgba(64, 96, 148, 0.30) 0%, rgba(18, 24, 34, 0) 62%), radial-gradient(52% 55% at 96% 100%, rgba(44, 68, 104, 0.34) 0%, rgba(18, 24, 34, 0) 65%), radial-gradient(40% 40% at 50% 120%, rgba(30, 48, 74, 0.40) 0%, rgba(18, 24, 34, 0) 70%)",
};

const ambientGrid: React.CSSProperties = {
  backgroundImage:
    "linear-gradient(to right, rgba(148, 163, 184, 0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.07) 1px, transparent 1px)",
  backgroundSize: "64px 64px",
  maskImage: "radial-gradient(85% 75% at 50% 35%, #000 0%, rgba(0,0,0,0.35) 60%, transparent 90%)",
  WebkitMaskImage: "radial-gradient(85% 75% at 50% 35%, #000 0%, rgba(0,0,0,0.35) 60%, transparent 90%)",
};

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

  const [activeSlide, setActiveSlide] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);

  useEffect(() => {
    if (carouselPaused || status === "authenticated") return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % INFO_SLIDES.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [carouselPaused, status]);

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
  const currentSlide = INFO_SLIDES[activeSlide];
  const CurrentSlideIcon = currentSlide.icon;

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#C3BBB3] px-3 py-6 sm:px-6 lg:px-8">
      <style>{`
        @keyframes bmamms-slide-in {
          from { opacity: 0; transform: translateX(20px); }
          to { opacity: 1; transform: translateX(0); }
        }
        .bmamms-slide { animation: bmamms-slide-in 0.45s ease both; }
        @media (min-width: 768px) {
          .login-auth { padding-block: clamp(12px, calc(50svh - 368px), 40px); }
        }
        @media (min-width: 768px) and (max-height: 757px) {
          .login-auth li button { padding-block: 4px; }
        }
        @media (min-width: 768px) and (max-height: 695px) {
          .login-auth form { margin-top: 6px; }
          .login-auth form > :not(:last-child) { margin-bottom: 4px; }
          .login-auth input { padding-block: 5px; }
          .login-auth h2 { line-height: 22px; }
          .login-auth .login-roles { margin-top: 6px; padding-top: 4px; min-height: 80px; }
          .login-auth .login-roles ul { margin-top: 2px; }
          .login-auth .login-tabs { margin-top: 4px; }
        }
        @media (min-width: 768px) and (max-width: 1023px),
               (min-width: 768px) and (max-height: 680px) {
          .login-showcase { padding: 24px; }
          .login-showcase h1 { font-size: 1.75rem; }
          .login-showcase > div + div { margin-top: 16px; }
        }
      `}</style>

      <div className="pointer-events-none absolute inset-0" style={ambientOverlay} aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0" style={ambientGrid} aria-hidden="true" />

      <div className="relative z-10 grid w-full max-w-6xl overflow-hidden rounded-3xl border border-white/10 bg-white shadow-[0_40px_100px_-32px_rgba(2,8,20,0.85)] md:h-[806px] md:max-h-[calc(100svh-3rem)] md:grid-cols-[1.02fr_1fr] md:grid-rows-1">
        {/* Institutional brand panel */}
        <aside
          className="group/pane relative flex cursor-pointer md:h-full md:min-h-0 flex-col overflow-hidden bg-[#18212F] text-white"
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const goPrevious = event.clientX - rect.left < rect.width / 2;
            setActiveSlide((prev) =>
              goPrevious
                ? (prev - 1 + INFO_SLIDES.length) % INFO_SLIDES.length
                : (prev + 1) % INFO_SLIDES.length,
            );
          }}
          onMouseEnter={() => setCarouselPaused(true)}
          onMouseLeave={() => setCarouselPaused(false)}
        >
          {/* Layer 1 — horizontal sliding photo track (z-0, behind everything) */}
          <div className="z-0 absolute inset-0 overflow-hidden">
            <div
              className="flex h-full w-full transition-transform duration-700 ease-in-out"
              style={{ transform: `translateX(-${activeSlide * 100}%)` }}
            >
              {INFO_SLIDES.map((slide) => (
                <div key={slide.title} className="relative h-full w-full min-w-full shrink-0">
                  <img
                    src={slide.image}
                    alt={slide.title}
                    className="h-full w-full object-cover object-center opacity-45"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Layer 2 — semi-transparent dark slate wash keeps photos visible, text crisp */}
          <div
            className="z-10 pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/50 to-slate-950/70"
            aria-hidden="true"
          />

          {/* Layer 3 — brand header, headline and frosted info card */}
          <div className="login-showcase relative z-20 flex h-full flex-col justify-between px-6 py-8 sm:px-9 sm:py-10 lg:px-11 lg:py-12">
            <div className="flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-white/15 bg-white/10 text-white backdrop-blur">
                <svg viewBox="0 0 32 32" className="size-7" fill="none" aria-hidden="true">
                  <rect
                    x="1.75"
                    y="1.75"
                    width="28.5"
                    height="28.5"
                    rx="7"
                    stroke="currentColor"
                    strokeOpacity="0.55"
                    strokeWidth="1.5"
                  />
                  <path d="M16 9v14M9 16h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                  <circle cx="7.5" cy="7.5" r="1.4" fill="currentColor" fillOpacity="0.7" />
                  <circle cx="24.5" cy="7.5" r="1.4" fill="currentColor" fillOpacity="0.7" />
                  <circle cx="7.5" cy="24.5" r="1.4" fill="currentColor" fillOpacity="0.7" />
                  <circle cx="24.5" cy="24.5" r="1.4" fill="currentColor" fillOpacity="0.7" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="text-lg font-bold tracking-[0.18em] text-white">BMAMMS</p>
                <p className="text-[11px] font-medium leading-snug text-slate-400">
                  Biomedical Asset &amp; Maintenance Management System
                </p>
              </div>
            </div>

            <div className="mt-10 lg:mt-0">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-300">
                {HOSPITAL_CODE} | {HOSPITAL_NAME}
              </p>
              <h1 className="mt-4 max-w-sm text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">
                Biomedical Asset & Maintenance Management System
              </h1>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
                BMAMMS is a single hospital management dashboard for the asset management system at {HOSPITAL_NAME}s.
                
              </p>
            </div>

            <div className="mt-8">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-5 shadow-xl shadow-black/40 backdrop-blur-md">
                <div key={activeSlide} className="bmamms-slide flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/15 text-white ring-1 ring-white/20">
                    <CurrentSlideIcon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{currentSlide.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-200/90">{currentSlide.text}</p>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2">
                {INFO_SLIDES.map((slide, index) => (
                  <button
                    key={slide.title}
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setActiveSlide(index);
                    }}
                    aria-label={`Show ${slide.title}`}
                    aria-current={index === activeSlide}
                    className={`h-1.5 rounded-full transition-all ${
                      index === activeSlide
                        ? "w-6 bg-white"
                        : "w-1.5 bg-white/35 hover:bg-white/60"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <span
            className="pointer-events-none absolute left-3 top-1/2 z-30 -translate-y-1/2 text-white opacity-0 transition-opacity duration-200 group-hover/pane:opacity-70"
            aria-hidden="true"
          >
            <ChevronLeft className="size-5" />
          </span>
          <span
            className="pointer-events-none absolute right-3 top-1/2 z-30 -translate-y-1/2 text-white opacity-0 transition-opacity duration-200 group-hover/pane:opacity-70"
            aria-hidden="true"
          >
            <ChevronRight className="size-5" />
          </span>
        </aside>

        {/* Authentication panel */}
        <section className="login-auth flex min-w-0 flex-col bg-white px-5 py-8 sm:px-8 sm:py-10 md:h-full md:min-h-0 md:overflow-hidden md:px-5 lg:px-10">
          <div className="scrollbar-slim mx-auto flex w-full max-w-md flex-col md:min-h-0 md:flex-1 md:overflow-y-auto">
            <div className={demoLoginEnabled ? "shrink-0" : "my-auto shrink-0 md:min-h-[min(480px,100%)]"}>
              <div className="md:min-h-16">
                <h2 className="text-xl font-semibold text-slate-900">
                  {mode === "signin" ? "Sign in to BMAMMS" : "Create your account"}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {mode === "signin"
                    ? (demoLoginEnabled ? "Use your hospital email, or pick a role." : "Use your hospital email to sign in.")
                    : "New accounts need a matching hospital profile before data is visible."}
                </p>
              </div>

              <div className="login-tabs mt-5 grid grid-cols-2 gap-1 md:mt-3 rounded-lg bg-slate-100 p-1">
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

              <form className="mt-5 space-y-3 md:mt-4 md:px-1" onSubmit={(event) => void handleSubmit(event)}>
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
              <div className="login-roles mt-6 flex min-h-0 flex-col border-t border-slate-200 pt-5 md:mt-4 md:min-h-[104px] md:flex-1 md:pt-3">
                <div className="flex shrink-0 flex-wrap items-baseline justify-between gap-1">
                  <h3 className="text-sm font-semibold text-slate-800">Quick Role Login</h3>
                  <p className="text-xs text-slate-500">Password: {DEMO_PASSWORD}</p>
                </div>

                <ul className="scrollbar-slim mt-2 grid min-h-0 grid-cols-1 content-start gap-1.5 border-y border-slate-100 py-1 pr-1 sm:grid-cols-2 md:flex-1 md:overflow-y-auto md:overscroll-contain md:pl-1 md:[scrollbar-gutter:stable]">
                  {DEMO_ACCOUNTS.map((account) => (
                    <li key={account.email}>
                      <button
                        type="button"
                        onClick={() => void handleDemoLogin(account.email)}
                        disabled={busy !== null}
                        className="group/role flex w-full items-center gap-2.5 rounded-md border border-slate-200/80 bg-white px-2.5 py-2 text-left transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-medium text-slate-700">
                          {initials(account.fullName)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-slate-800">
                            {account.roleLabel}
                          </span>
                          <span className="block truncate text-[11px] text-slate-500">
                            {account.fullName} · {account.deptCode}
                          </span>
                        </span>
                        {busy === account.email ? (
                          <Spinner />
                        ) : (
                          <span
                            className="ml-1 shrink-0 text-xs text-slate-400 opacity-0 transition-opacity group-hover/role:opacity-100"
                            aria-hidden="true"
                          >
                            -&gt;
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          <p className="mt-6 shrink-0 text-center text-[11px] text-slate-400 md:mt-3">
            {HOSPITAL_CODE} · Biomedical Asset &amp; Maintenance Management System
          </p>
        </section>
      </div>
    </div>
  );
}
