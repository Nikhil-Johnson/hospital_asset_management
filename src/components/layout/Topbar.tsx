import { Link } from "react-router-dom";
import { Menu, Plus, Search } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { CREATE_SERVICE_CALL_ROLES } from "@/config/navigation";
import { NotificationBell } from "@/components/layout/NotificationBell";

export function Topbar({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  const { hospitalName, hospitalCode, role } = useAuth();
  const canCreateCall = role ? CREATE_SERVICE_CALL_ROLES.includes(role) : false;

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="grid size-10 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:border-clinical-300 hover:text-clinical-700 lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>

        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">{hospitalName}</p>
          <p className="text-[10px] font-medium uppercase tracking-widest text-slate-400">
            {hospitalCode} · Phase 1
          </p>
        </div>

        <div className="mx-auto hidden max-w-md flex-1 md:block">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              disabled
              placeholder="Search assets, tickets, indents… (Stage 5)"
              aria-label="Global search (available in Stage 5)"
              className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-500 placeholder:text-slate-400"
            />
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {canCreateCall ? (
            <Link
              to="/tickets?new=1"
              className="hidden items-center gap-1.5 rounded-lg bg-clinical-700 px-3 py-2 text-sm font-semibold text-white hover:bg-clinical-800 sm:inline-flex"
            >
              <Plus className="size-4" aria-hidden="true" />
              Create Service Call
            </Link>
          ) : null}
          <NotificationBell />
        </div>
      </div>
    </header>
  );
}
