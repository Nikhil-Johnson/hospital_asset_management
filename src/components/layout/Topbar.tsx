import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { LogOut, Menu, Search, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { NotificationBell } from "@/components/layout/NotificationBell";
import {
  NAV_ITEMS,
  NAV_SECTIONS,
  ROLE_LABELS,
  canAccessNav,
  type NavItem,
  type NavSection,
} from "@/config/navigation";
import { initials } from "@/lib/format";

const linkBase = "flex h-14 items-center border-b-2 px-1 text-sm transition-colors duration-150";

function sectionItems(section: NavSection, role: Parameters<typeof canAccessNav>[0]): NavItem[] {
  return section.keys
    .filter((key) => canAccessNav(role, key))
    .map((key) => NAV_ITEMS.find((item) => item.key === key))
    .filter((item): item is NavItem => Boolean(item));
}

export function Topbar() {
  const { appUser, role, hospitalName, hospitalCode, signOut } = useAuth();
  const location = useLocation();

  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [userOpen, setUserOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const headerRef = useRef<HTMLElement>(null);

  const sections = useMemo(
    () =>
      NAV_SECTIONS.map((section) => ({ ...section, items: sectionItems(section, role) })).filter(
        (section) => section.items.length > 0,
      ),
    [role],
  );

  const closeAll = () => {
    setOpenMenu(null);
    setUserOpen(false);
    setSearchOpen(false);
    setMobileOpen(false);
  };

  // Close every overlay whenever the route changes.
  useEffect(() => {
    closeAll();
  }, [location.pathname]);

  const anyOpen = openMenu !== null || userOpen || searchOpen || mobileOpen;

  useEffect(() => {
    if (!anyOpen) return;

    const onPointerDown = (event: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) closeAll();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAll();
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [anyOpen]);

  const roleLabel = role ? ROLE_LABELS[role] : "No role";

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-30 h-14 border-b border-stone-200/90 bg-[#FAFAF8] px-4 lg:px-8"
    >
      <div className="mx-auto flex h-14 w-full max-w-[1360px] items-center gap-2 lg:gap-4">
        <button
          type="button"
          onClick={() => setMobileOpen((value) => !value)}
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={mobileOpen}
          className="grid size-9 shrink-0 place-items-center rounded-md text-stone-600 transition-colors hover:bg-stone-200/60 hover:text-stone-900 lg:hidden"
        >
          {mobileOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
        </button>

        <Link
          to="/dashboard"
          className="flex shrink-0 items-center gap-2 transition-opacity hover:opacity-80"
          aria-label="BMAMMS home"
        >
          <span className="grid size-8 place-items-center rounded-md bg-[#115E59] text-white">
            <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
              <path d="M10 2h4v8h8v4h-8v8h-4v-8H2v-4h8V2Z" />
            </svg>
          </span>
          <span className="text-base font-bold tracking-tight text-stone-900">BMAMMS</span>
        </Link>

        <nav aria-label="Primary" className="ml-2 hidden items-center gap-3 lg:flex xl:gap-5">
          {sections.map((section) => {
            const active = section.items.some((item) => location.pathname === item.path);

            if (section.id === "overview") {
              const item = section.items[0]!;
              return (
                <NavLink
                  key={section.id}
                  to={item.path}
                  className={({ isActive }) =>
                    `${linkBase} ${
                      isActive
                        ? "border-[#115E59] font-semibold text-stone-950"
                        : "border-transparent text-stone-600 hover:text-stone-900"
                    }`
                  }
                >
                  {section.label}
                </NavLink>
              );
            }

            const isOpen = openMenu === section.id;

            return (
              <div
                key={section.id}
                className="relative"
                onMouseEnter={() => setOpenMenu(section.id)}
                onMouseLeave={() => setOpenMenu((current) => (current === section.id ? null : current))}
              >
                <button
                  type="button"
                  onClick={() => setOpenMenu((current) => (current === section.id ? null : section.id))}
                  aria-expanded={isOpen}
                  aria-haspopup="true"
                  className={`${linkBase} cursor-pointer ${
                    active
                      ? "border-[#115E59] font-semibold text-stone-950"
                      : "border-transparent text-stone-600 hover:text-stone-900"
                  }`}
                >
                  {section.label}
                </button>

                {isOpen ? (
                  <div className="absolute left-0 top-full z-50 min-w-60 border border-stone-200 bg-white py-1.5 shadow-[0_18px_40px_-28px_rgba(28,25,34,0.5)]">
                    {section.items.map((item) => (
                      <NavLink
                        key={item.key}
                        to={item.path}
                        onClick={() => setOpenMenu(null)}
                        className={({ isActive }) =>
                          `block px-4 py-2 text-sm transition-colors ${
                            isActive
                              ? "font-semibold text-[#115E59]"
                              : "text-stone-700 hover:bg-stone-50 hover:text-[#115E59]"
                          }`
                        }
                      >
                        {item.label}
                      </NavLink>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((value) => !value);
                setUserOpen(false);
              }}
              aria-label="Global search"
              aria-expanded={searchOpen}
              className="grid size-9 place-items-center rounded-md text-stone-600 transition-colors hover:bg-stone-200/60 hover:text-stone-900"
            >
              <Search className="size-4.5" aria-hidden="true" />
            </button>
            {searchOpen ? (
              <div className="absolute right-0 z-50 mt-2 w-[min(18rem,calc(100vw-2rem))] border border-stone-200 bg-white p-2 shadow-[0_18px_40px_-28px_rgba(28,25,34,0.5)]">
                <input
                  type="search"
                  disabled
                  placeholder="Search assets, tickets, indents..."
                  aria-label="Global search"
                  className="w-full cursor-not-allowed border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs text-stone-500 placeholder:text-stone-400"
                />
                <p className="px-1 pt-1.5 text-[10px] text-stone-500">Global search arrives in a later release.</p>
              </div>
            ) : null}
          </div>

          <NotificationBell />

          <span className="mx-1 hidden h-6 w-px bg-stone-200 sm:block" aria-hidden="true" />

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setUserOpen((value) => !value);
                setSearchOpen(false);
              }}
              aria-label="Account menu"
              aria-expanded={userOpen}
              className="flex items-center gap-2 rounded-md px-1 py-1 transition-colors hover:bg-stone-200/60 sm:px-1.5"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#115E59]/10 text-[11px] font-semibold text-[#115E59]">
                {appUser ? initials(appUser.full_name) : "?"}
              </span>
              <span className="hidden text-left xl:block">
                <span className="block max-w-[9rem] truncate text-xs font-semibold text-stone-900">
                  {appUser?.full_name ?? "Unknown user"}
                </span>
                <span className="block text-[10px] uppercase tracking-[0.06em] text-stone-500">{roleLabel}</span>
              </span>
            </button>

            {userOpen ? (
              <div className="absolute right-0 z-50 mt-2 w-64 border border-stone-200 bg-white shadow-[0_18px_40px_-28px_rgba(28,25,34,0.5)]">
                <div className="border-b border-stone-100 px-4 py-3">
                  <p className="truncate text-sm font-semibold text-stone-900">{appUser?.full_name ?? "Unknown user"}</p>
                  <p className="mt-0.5 text-xs text-stone-600">{roleLabel}</p>
                  <p className="mt-1 truncate text-[11px] text-stone-500">
                    {hospitalName} · {hospitalCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-stone-700 transition-colors hover:bg-stone-50 hover:text-[#115E59]"
                >
                  <LogOut className="size-3.5" aria-hidden="true" />
                  Log out
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {mobileOpen ? (
        <>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-x-0 bottom-0 top-14 z-30 bg-stone-900/30 lg:hidden"
          />
          <div className="fixed inset-x-0 top-14 z-40 max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-b border-stone-200 bg-[#FAFAF8] px-4 pb-4 pt-2 lg:hidden">
            <nav aria-label="Mobile navigation">
              {sections.map((section) => (
                <div key={section.id} className="border-b border-stone-200/70 py-2 last:border-b-0">
                  {section.items.length > 1 ? (
                    <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-stone-500">
                      {section.label}
                    </p>
                  ) : null}
                  {section.items.map((item) => (
                    <NavLink
                      key={item.key}
                      to={item.path}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `block rounded-md px-2 py-2 text-sm transition-colors ${
                          isActive
                            ? "bg-white font-semibold text-stone-950"
                            : "text-stone-700 hover:bg-stone-200/50 hover:text-stone-950"
                        }`
                      }
                    >
                      {item.label}
                    </NavLink>
                  ))}
                </div>
              ))}
            </nav>
          </div>
        </>
      ) : null}
    </header>
  );
}
