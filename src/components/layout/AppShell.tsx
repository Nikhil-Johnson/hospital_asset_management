import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Topbar } from "@/components/layout/Topbar";
import { useHospitalScope } from "@/context/HospitalScopeContext";
import { ExecutiveOverview } from "@/pages/ExecutiveOverview";

export function AppShell() {
  const { activeHospital, isAllHospitals } = useHospitalScope();
  const { pathname } = useLocation();
  const awaitingHospital = !isAllHospitals && !activeHospital;
  if (isAllHospitals && !["/dashboard", "/reports", "/settings"].includes(pathname)) return <Navigate to="/dashboard" replace />;
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#F7F7F5] text-stone-900">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#115E59] focus:shadow-panel"
      >
        Skip to content
      </a>

      <Topbar />

      <div key={pathname} className="page-scroll flex min-h-0 flex-1 flex-col overflow-y-auto">
        <main id="main" className="flex-1">
          <div className="mx-auto w-full max-w-[1424px] px-4 py-6 lg:px-8">
            {isAllHospitals && pathname === "/dashboard" ? (
              <ExecutiveOverview />
            ) : awaitingHospital && pathname !== "/dashboard" && pathname !== "/" ? (
              <div role="status" aria-label="Loading workspace" className="space-y-4 motion-safe:animate-pulse">
                <div className="h-9 w-64 max-w-full rounded-lg bg-stone-200/60" />
                <div className="h-44 rounded-xl bg-white/80" />
              </div>
            ) : (
              <Outlet />
            )}
          </div>
        </main>

        <footer className="mt-auto border-t border-stone-200/80 px-4 py-4 text-xs text-stone-500 lg:px-8">
          <div className="mx-auto w-full max-w-[1360px]">
            BMAMMS{!awaitingHospital && <> · {isAllHospitals ? "All Hospitals" : activeHospital?.code}</>}
          </div>
        </footer>
      </div>
    </div>
  );
}
