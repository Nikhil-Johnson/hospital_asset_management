import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { LogOut, ShieldAlert } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { FullPageLoader } from "@/components/ui/Feedback";
import type { NavKey } from "@/config/navigation";
import { NotAuthorized } from "@/pages/NotAuthorized";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status, notice, signOut } = useAuth();
  const location = useLocation();

  if (status === "loading") return <FullPageLoader label="Restoring your session…" />;

  if (status === "profile_missing") {
    return (
      <div className="grid min-h-dvh place-items-center bg-slate-100 px-4">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-panel">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full bg-amber-50 text-amber-700">
              <ShieldAlert className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-base font-semibold text-slate-900">Profile not linked</h1>
              <p className="text-xs text-slate-500">Signed in, but no hospital profile was found.</p>
            </div>
          </div>
          <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            {notice ?? "Ask a hospital administrator to provision your account under System Settings."}
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    );
  }

  if (status === "unauthenticated") {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}

export function RequireModule({ navKey, children }: { navKey: NavKey; children: ReactNode }) {
  const { canAccess, role } = useAuth();
  if (!canAccess(navKey)) return <NotAuthorized role={role} />;
  return <>{children}</>;
}
