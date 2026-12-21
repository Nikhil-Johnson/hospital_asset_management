import { Outlet } from "react-router-dom";
import { Topbar } from "@/components/layout/Topbar";
import { HOSPITAL_CODE } from "@/lib/constants";

export function AppShell() {
  return (
    <div className="flex min-h-dvh flex-col bg-[#F7F7F5] text-stone-900">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#115E59] focus:shadow-panel"
      >
        Skip to content
      </a>

      <Topbar />

      <main id="main" className="flex-1">
        <div className="mx-auto w-full max-w-[1360px] px-4 py-6 lg:px-8">
          <Outlet />
        </div>
      </main>

      <footer className="mt-auto border-t border-stone-200/80 px-4 py-4 text-xs text-stone-500 lg:px-8">
        <div className="mx-auto w-full max-w-[1360px]">
          BMAMMS · {HOSPITAL_CODE} · Phase 1. Registry, procurement, maintenance, calibration, spares,
          transfers, utilisation, reporting and settings are live.
        </div>
      </footer>
    </div>
  );
}
