import { NavLink } from "react-router-dom";
import { HeartPulse, LogOut, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { NAV_GROUPS, ROLE_LABELS, navItemsForRole } from "@/config/navigation";
import { initials } from "@/lib/format";

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { appUser, role, signOut } = useAuth();
  const items = navItemsForRole(role);

  return (
    <>
      {open ? (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-slate-800 bg-slate-900 text-slate-200 transition-transform duration-200 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="Main navigation"
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-clinical-600 text-white">
            <HeartPulse className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-wide text-white">BMAMMS</p>
            <p className="text-[11px] font-medium uppercase tracking-widest text-clinical-300">GMCH-01</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="size-5" />
          </button>
        </div>

        <nav className="scrollbar-slim flex-1 overflow-y-auto px-3 py-4">
          {NAV_GROUPS.map((group) => {
            const groupItems = items.filter((item) => item.group === group.id);
            if (groupItems.length === 0) return null;

            return (
              <div key={group.id} className="mb-5">
                <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                  {group.label}
                </p>
                <ul className="space-y-1">
                  {groupItems.map((item) => (
                    <li key={item.key}>
                      <NavLink
                        to={item.path}
                        onClick={onClose}
                        className={({ isActive }) =>
                          `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                            isActive
                              ? "bg-clinical-500/15 font-semibold text-white ring-1 ring-inset ring-clinical-400/40"
                              : "text-slate-300 hover:bg-white/5 hover:text-white"
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <item.icon
                              className={`size-4.5 shrink-0 ${isActive ? "text-clinical-300" : "text-slate-400 group-hover:text-clinical-300"}`}
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1 truncate">{item.label}</span>
                            {item.stage > 2 ? (
                              <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
                                S{item.stage}
                              </span>
                            ) : null}
                          </>
                        )}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-bold text-white">
              {appUser ? initials(appUser.full_name) : "?"}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{appUser?.full_name ?? "Unknown user"}</p>
              <p className="truncate text-[11px] text-slate-400">
                {role ? ROLE_LABELS[role] : "No role"}
                {appUser?.designation ? ` · ${appUser.designation}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-200"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Log out
          </button>
        </div>
      </aside>
    </>
  );
}
