import {
  BadgeCheck,
  Boxes,
  CalendarCheck,
  ClipboardList,
  PackageSearch,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useDashboardStats } from "@/hooks/useDashboardStats";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Banner } from "@/components/ui/Feedback";
import { ROLE_LABELS, navItemsForRole } from "@/config/navigation";
import { greeting, todayLong } from "@/lib/format";
export function Dashboard() {
  const { appUser, role, canAccess } = useAuth();
  const { stats, scope, loading, error, refresh } = useDashboardStats(appUser);

  const allowedModules = navItemsForRole(role).filter((item) => item.key !== "dashboard");
  const showSpares = canAccess("spares");

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-clinical-700">{todayLong()}</p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">
            {greeting()}
            {appUser ? `, ${appUser.full_name}` : ""}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Live counts from your Supabase project — scoped by role, department and hospital policy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {role ? <Badge tone="clinical">{ROLE_LABELS[role]}</Badge> : null}
          <Badge tone={scope.mode === "department" ? "info" : "neutral"}>
            {scope.mode === "department" ? `Scoped · ${scope.label}` : "Hospital-wide"}
          </Badge>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-clinical-300 hover:text-clinical-700 disabled:opacity-60"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </header>

      {error ? (
        <Banner tone="danger" title="Live data could not be loaded">
          {error} — if this persists, re-run the session or check RLS in Supabase.
        </Banner>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Assets tracked"
          value={stats.assetsActive}
          hint={`${stats.assetsActive} active · ${stats.assetsUnderMaintenance} under maintenance · ${stats.assetsTotal} total`}
          icon={Boxes}
          tone="clinical"
          loading={loading}
        />
        <StatCard
          label="Open service calls"
          value={stats.openTickets}
          hint={`${stats.criticalTickets} critical · excludes resolved & closed`}
          icon={Wrench}
          tone={stats.criticalTickets > 0 ? "rose" : "slate"}
          loading={loading}
        />
        <StatCard
          label="Indents awaiting approval"
          value={stats.pendingIndents}
          hint="PENDING_HOD + PENDING_PRINCIPAL"
          icon={ClipboardList}
          tone="amber"
          loading={loading}
        />
        <StatCard
          label="PM due in 30 days"
          value={stats.pmDue30}
          hint={`${stats.pmOverdue} already overdue`}
          icon={CalendarCheck}
          tone={stats.pmOverdue > 0 ? "violet" : "clinical"}
          loading={loading}
        />
        {showSpares ? (
          <StatCard
            label="Low-stock spares"
            value={stats.lowStockSpares}
            hint="current_stock ≤ reorder_level"
            icon={PackageSearch}
            tone={stats.lowStockSpares > 0 ? "amber" : "slate"}
            loading={loading}
          />
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Your access"
            description="Navigation is generated from the role matrix — RLS remains hospital-scoped in Phase 1."
            action={<Badge tone="neutral">{allowedModules.length} modules</Badge>}
          />
          <CardBody className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {allowedModules.map((item) => (
                <Link
                  key={item.key}
                  to={item.path}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-clinical-300 hover:bg-clinical-50 hover:text-clinical-800"
                >
                  {item.label}
                </Link>
              ))}
            </div>
            <div className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-clinical-600" aria-hidden="true" />
              <span>
                {scope.mode === "department"
                  ? "Dashboard counts are filtered to your department. Technicians also see tickets assigned to them."
                  : "Your role is hospital-wide. Department-level visibility arrives in Phase 2 with the RLS function swap."}
              </span>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Phase 1 modules"
            description="Every module reads and writes the same live schema — there is no mock data in the app."
            action={
              <Badge tone="success">
                <BadgeCheck className="size-3" aria-hidden="true" />
                Live
              </Badge>
            }
          />
          <CardBody>
            <ol className="space-y-3 text-sm">
              {[
                {
                  label: "Registry & procurement",
                  text: "Catalogues, indents, PO uploads, payments, asset registration & bulk import",
                },
                {
                  label: "Maintenance",
                  text: "PM schedules, breakdown calls, calibration, spares, transfers and utilisation",
                },
                {
                  label: "Governance",
                  text: "Thirteen reports with CSV/Excel/PDF export, settings, custom fields and the audit trail",
                },
              ].map((entry) => (
                <li key={entry.label} className="flex items-start gap-3">
                  <span className="mt-0.5 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    {entry.label}
                  </span>
                  <span className="text-slate-600">{entry.text}</span>
                </li>
              ))}
            </ol>
            <div className="mt-4 flex flex-wrap gap-2">
              {(allowedModules.filter((item) => item.key === "reports" || item.key === "settings").length > 0
                ? allowedModules.filter((item) => item.key === "reports" || item.key === "settings")
                : allowedModules.slice(0, 3)
              ).map((item) => (
                <Link
                  key={item.key}
                  to={item.path}
                  className="rounded-lg border border-clinical-200 bg-clinical-50 px-2 py-1 text-[11px] font-semibold text-clinical-800 hover:border-clinical-400"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
