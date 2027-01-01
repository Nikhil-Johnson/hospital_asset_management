import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useMatch } from "react-router-dom";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { FullPageLoader } from "@/components/ui/Feedback";
import { useAuth } from "@/context/AuthContext";
import { version } from "../../../package.json";
import "./portal.css";

export const portalWidth = "mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-12";

function CursorAura() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const aura = ref.current!;
    const enabled = matchMedia(
      "(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)",
    );
    function hide() {
      aura.removeAttribute("data-visible");
    }
    function move(event: PointerEvent) {
      if (event.pointerType !== "mouse") return hide();
      aura.style.translate = `${event.clientX}px ${event.clientY}px`;
      aura.toggleAttribute("data-visible", true);
    }
    function sync() {
      if (enabled.matches) window.addEventListener("pointermove", move);
      else {
        window.removeEventListener("pointermove", move);
        hide();
      }
    }
    sync();
    enabled.addEventListener("change", sync);
    document.documentElement.addEventListener("pointerleave", hide);
    window.addEventListener("blur", hide);
    window.addEventListener("keydown", hide);
    return () => {
      enabled.removeEventListener("change", sync);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", hide);
      window.removeEventListener("blur", hide);
      window.removeEventListener("keydown", hide);
    };
  }, []);

  return <span ref={ref} aria-hidden="true" className="portal-cursor" />;
}

export function LoginLink({ large = false }: { large?: boolean }) {
  return (
    <Link
      to="/login"
      className={`portal-login inline-flex justify-center rounded-full text-sm font-semibold text-white ${large ? "portal-aura px-10 py-3.5" : "px-5 py-2 sm:px-7 sm:py-2.5"}`}
    >
      Login
    </Link>
  );
}

function PortalHeader({ showNotices }: { showNotices: () => void }) {
  const login = useMatch("/login");
  const { key } = useLocation();
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const about = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [key]);

  useLayoutEffect(() => {
    const bar = header.current;
    const capabilities = document.getElementById("capabilities");
    if (!bar || !capabilities) return;
    const updateContrast = () => {
      const section = capabilities.getBoundingClientRect();
      const bounds = bar.getBoundingClientRect();
      bar.toggleAttribute("data-over-dark", section.top <= bounds.bottom + 32 && section.bottom >= bounds.top);
    };
    updateContrast();
    window.addEventListener("scroll", updateContrast, { passive: true });
    window.addEventListener("resize", updateContrast);
    return () => {
      window.removeEventListener("scroll", updateContrast);
      window.removeEventListener("resize", updateContrast);
      bar.removeAttribute("data-over-dark");
    };
  }, [login?.pathname]);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!header.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("main > section[id], #contact"));
    const observer = new IntersectionObserver(
      () => {
        const current = sections
          .filter((node) => node.getBoundingClientRect().top <= innerHeight * 0.36)
          .pop();
        setActive(current?.id ?? "");
      },
      { rootMargin: "0px 0px -65% 0px" },
    );
    const contact = new IntersectionObserver(([entry]) => setContact(entry.intersectionRatio >= 0.85), {
      threshold: 0.85,
    });
    sections.forEach((node) => observer.observe(node));
    contact.observe(document.getElementById("contact")!);
    return () => {
      observer.disconnect();
      contact.disconnect();
    };
  }, [login?.pathname]);
  const [active, setActive] = useState("");
  const [atContact, setContact] = useState(false);
  const mark = (id: string) => ((atContact ? "contact" : active) === id ? "location" : undefined);

  return (
    <>
      <header
        ref={header}
        className="portal-bar"
        onKeyDown={(event) => {
          if (open && event.key === "Escape") {
            setOpen(false);
            menu.current?.focus();
          }
        }}
      >
        <Link to="/" aria-label="BMAMMS home" className="flex items-center">
          <BrandLogo />
        </Link>
        <nav aria-label="Portal" className="flex items-center gap-1 text-sm font-medium sm:gap-3">
          <Link className="portal-nav-item" aria-current={!login ? mark("") : undefined} to="/">
            Home
          </Link>
          <button
            ref={menu}
            type="button"
            className="portal-nav-item lg:hidden"
            aria-expanded={open}
            aria-controls="portal-links"
            onClick={() => setOpen(!open)}
          >
            Menu
          </button>
          <div id="portal-links" className={`portal-links ${open ? "flex" : "hidden"} lg:flex`}>
            <button
              type="button"
              className="portal-nav-item"
              onClick={() => {
                if (open) menu.current?.focus();
                setOpen(false);
                about.current?.showModal();
              }}
            >
              About
            </button>
            <Link className="portal-nav-item" aria-current={mark("capabilities")} to="/#capabilities">
              Capabilities
            </Link>
            <Link className="portal-nav-item" aria-current={mark("workflow")} to="/#workflow">
              Workflow
            </Link>
            <button
              type="button"
              className="portal-nav-item"
              aria-haspopup="dialog"
              onClick={() => {
                if (open) menu.current?.focus();
                setOpen(false);
                showNotices();
              }}
            >
              Notifications
            </button>
            <Link className="portal-nav-item" aria-current={mark("contact")} to="#contact">
              Contact Us
            </Link>
          </div>
        </nav>
        {!login && <LoginLink />}
      </header>
      <dialog
        ref={about}
        aria-labelledby="about-title"
        className="m-auto w-[min(90%,30rem)] rounded-2xl border border-white bg-white/90 p-7 shadow-xl backdrop-blur-xl backdrop:bg-stone-950/30"
      >
        <h2 id="about-title" className="text-2xl font-semibold tracking-tight">
          About BMAMMS
        </h2>
        <p className="mt-4 leading-relaxed text-stone-700">
          The Biomedical Asset &amp; Maintenance Management System connects hospital departments, biomedical
          engineers, purchasing teams and accounts staff. Each team can follow equipment through the stages it
          manages, from the first request to disposal.
        </p>
        <form method="dialog" className="mt-6 text-right">
          <button className="rounded-full bg-clinical-800 px-6 py-2 text-sm font-semibold text-white hover:bg-clinical-900">
            Close
          </button>
        </form>
      </dialog>
    </>
  );
}

export function PortalLayout() {
  const notices = useRef<HTMLDialogElement>(null);
  const showNotices = () => notices.current?.showModal();
  const { status } = useAuth();
  const { hash, key } = useLocation();

  useLayoutEffect(() => {
    if (status === "loading" || status === "authenticated") return;
    const section = document.getElementById(hash.slice(1));
    if (section) section.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: "instant" });
  }, [hash, key, status]);

  if (status === "loading") return <FullPageLoader label="Restoring your session…" />;
  if (status === "authenticated") return <Navigate to="/dashboard" replace />;

  return (
    <div className="portal flex min-h-dvh flex-col">
      <CursorAura />
      <PortalHeader showNotices={showNotices} />
      <dialog
        ref={notices}
        aria-labelledby="notices-title"
        className="m-auto w-[min(90%,30rem)] rounded-2xl border border-white bg-white/95 p-6 shadow-xl backdrop-blur-xl backdrop:bg-stone-950/30"
      >
        <h2 id="notices-title" className="text-2xl font-semibold tracking-tight">Notifications</h2>
        <p className="mt-2 text-sm text-stone-600">Current version {version}</p>
        <p className="mt-5 border-t border-stone-200 pt-5 text-stone-700">
          No new version updates or hospital notices.
        </p>
        <form method="dialog" className="mt-6 text-right">
          <button className="rounded-full bg-clinical-800 px-6 py-2 text-sm font-semibold text-white hover:bg-clinical-900">
            Close
          </button>
        </form>
      </dialog>
      <main className="flex flex-1 flex-col">
        <Outlet />
      </main>
      <footer id="contact" className="border-t border-stone-200 bg-stone-100 text-xs text-stone-600">
        <div className={`${portalWidth} flex flex-wrap items-center justify-between gap-5 py-6`}>
          <div>
            <BrandLogo />
            <p className="mt-2 text-sm font-semibold">Contact Us</p>
            <p className="mt-1">
              For account access, contact your hospital administrator. For equipment support, contact
              biomedical engineering.
            </p>
          </div>
          <nav aria-label="Quick links" className="flex flex-wrap gap-5 font-medium">
            <Link to="/">Home</Link>
            <Link to="/#capabilities">Capabilities</Link>
            <Link to="/#workflow">Workflow</Link>
            <button type="button" aria-haspopup="dialog" onClick={showNotices}>
              Notifications
            </button>
            <Link to="/login">Login</Link>
          </nav>
          <div className="flex w-full justify-between border-t border-stone-200 pt-4">
            <span>© {new Date().getFullYear()} BMAMMS</span>
            <span>Version {version}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
