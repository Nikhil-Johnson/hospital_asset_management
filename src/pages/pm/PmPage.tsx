import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { usePmData, type PmScheduleWithRefs } from "@/hooks/usePmData";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button, inputClass, selectClass } from "@/components/ui/Form";
import { SummaryTile } from "@/components/ui/SummaryTile";
import { Tabs } from "@/components/ui/Tabs";
import { ROLE_LABELS } from "@/config/navigation";
import { PM_SCHEDULE_TONES, RISK_LABELS, RISK_TONES, OPERATIONAL_LABELS } from "@/lib/display";
import { formatDate } from "@/lib/format";
import { CompletePmModal } from "@/pages/pm/CompletePmModal";

type PmTab = "OPEN" | "DUE" | "UPCOMING" | "OVERDUE" | "COMPLETED" | "ESCALATED";
type PmBucket = "DUE" | "UPCOMING" | "OVERDUE" | "COMPLETED" | "ESCALATED_TO_BREAKDOWN";

const DAY_MS = 86_400_000;

function scheduleBucket(schedule: PmScheduleWithRefs): PmBucket {
  if (schedule.status === "COMPLETED") return "COMPLETED";
  if (schedule.status === "ESCALATED_TO_BREAKDOWN") return "ESCALATED_TO_BREAKDOWN";
  const due = new Date(`${schedule.scheduled_date}T23:59:59`).getTime();
  if (Number.isNaN(due)) return "UPCOMING";
  const days = Math.ceil((due - Date.now()) / DAY_MS);
  if (days < 0) return "OVERDUE";
  if (days <= 7) return "DUE";
  return "UPCOMING";
}

function bucketBadge(bucket: PmBucket) {
  switch (bucket) {
    case "OVERDUE":
      return <Badge tone="danger">Overdue</Badge>;
    case "DUE":
      return <Badge tone="warning">Due</Badge>;
    case "UPCOMING":
      return <Badge tone="info">Upcoming</Badge>;
    case "COMPLETED":
      return <Badge tone="success">Completed</Badge>;
    case "ESCALATED_TO_BREAKDOWN":
      return <Badge tone="warning">Escalated</Badge>;
  }
}

export function PmPage() {
  const { appUser, role, hospitalId } = useAuth();
  const data = usePmData(hospitalId, appUser);

  const [tab, setTab] = useState<PmTab>("OPEN");
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [assigneeFilter, setAssigneeFilter] = useState("ALL");
  const [completeTarget, setCompleteTarget] = useState<PmScheduleWithRefs | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; message: string } | null>(null);

  const canAssign = role === "BME_ENGINEER" || role === "HOSPITAL_ADMIN" || role === "SUPER_ADMIN";
  const canComplete = role === "BME_STAFF" || role === "BME_ENGINEER";
  const wideScope = !["DEPT_HOD", "BME_STAFF", "TECHNICIAN"].includes(role ?? "");

  const staff = useMemo(
    () =>
      data.users.filter((user) =>
        ["BME_ENGINEER", "BME_STAFF", "TECHNICIAN"].includes(user.role),
      ),
    [data.users],
  );

  const logBySchedule = useMemo(() => {
    const map = new Map<string, (typeof data.pmLogs)[number]>();
    for (const log of data.pmLogs) {
      if (!map.has(log.schedule_id)) map.set(log.schedule_id, log);
    }
    return map;
  }, [data.pmLogs]);

  const buckets = useMemo(() => {
    const counts = { OPEN: 0, DUE: 0, UPCOMING: 0, OVERDUE: 0, COMPLETED: 0, ESCALATED: 0 };
    for (const schedule of data.schedules) {
      const bucket = scheduleBucket(schedule);
      counts[bucket === "ESCALATED_TO_BREAKDOWN" ? "ESCALATED" : bucket] += 1;
      if (bucket === "DUE" || bucket === "UPCOMING" || bucket === "OVERDUE") counts.OPEN += 1;
    }
    return counts;
  }, [data.schedules]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return data.schedules
      .filter((schedule) => {
        const bucket = scheduleBucket(schedule);
        if (tab === "OPEN" && bucket !== "DUE" && bucket !== "UPCOMING" && bucket !== "OVERDUE") return false;
        if (tab === "DUE" && bucket !== "DUE") return false;
        if (tab === "UPCOMING" && bucket !== "UPCOMING") return false;
        if (tab === "OVERDUE" && bucket !== "OVERDUE") return false;
        if (tab === "COMPLETED" && bucket !== "COMPLETED") return false;
        if (tab === "ESCALATED" && bucket !== "ESCALATED_TO_BREAKDOWN") return false;
        if (departmentFilter !== "ALL" && schedule.asset?.current_department_id !== departmentFilter) return false;
        if (assigneeFilter === "UNASSIGNED" && schedule.assigned_to) return false;
        if (assigneeFilter !== "ALL" && assigneeFilter !== "UNASSIGNED" && schedule.assigned_to !== assigneeFilter) {
          return false;
        }
        if (!term) return true;
        return [
          schedule.asset?.permanent_asset_code,
          schedule.catalog?.equipment_name,
          schedule.catalog?.model_no,
          schedule.department?.dept_name,
          schedule.assignee?.full_name,
        ]
          .filter(Boolean)
          .some((value) => value?.toLowerCase().includes(term));
      })
      .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  }, [assigneeFilter, data.schedules, departmentFilter, search, tab]);

  async function handleAssign(schedule: PmScheduleWithRefs, userId: string) {
    setFeedback(null);
    try {
      await data.assignSchedule(schedule.schedule_id, userId || null);
      setFeedback({ tone: "success", message: "PM assignee updated." });
    } catch (cause) {
      setFeedback({ tone: "danger", message: cause instanceof Error ? cause.message : "Could not assign the schedule." });
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900">Preventive Maintenance</h1>
            <Badge tone="clinical">Stage 4</Badge>
            {role ? <Badge tone="neutral">{ROLE_LABELS[role]}</Badge> : null}
          </div>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Trigger-generated PM queue. Complete a visit with a pass/fail checklist, attach the PM report, or escalate a
            detected fault straight into a breakdown service call.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void data.refresh()}
          disabled={data.loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-clinical-300 hover:text-clinical-700 disabled:opacity-60"
        >
          <RefreshCw className={`size-3.5 ${data.loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </button>
      </header>

      {data.error ? (
        <Banner tone="danger" title="PM queue could not be loaded">
          {data.error}
        </Banner>
      ) : null}
      {feedback ? (
        <Banner tone={feedback.tone} onDismiss={() => setFeedback(null)}>
          {feedback.message}
        </Banner>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile label="Overdue" value={buckets.OVERDUE} hint="Past the scheduled date" tone="danger" />
        <SummaryTile label="Due in 7 days" value={buckets.DUE} hint="Complete this week" tone="warning" />
        <SummaryTile label="Upcoming" value={buckets.UPCOMING} hint="Scheduled beyond 7 days" />
        <SummaryTile
          label="Completed"
          value={buckets.COMPLETED}
          hint={`${buckets.ESCALATED} escalated to breakdown`}
          tone="success"
        />
      </div>

      <Card>
        <CardBody className="py-0">
          <Tabs
            ariaLabel="PM queue tabs"
            active={tab}
            onChange={setTab}
            tabs={[
              {
                key: "OPEN",
                label: "All open",
                icon: <Clock className="size-4" aria-hidden="true" />,
                badge: <Badge tone="neutral">{buckets.OPEN}</Badge>,
              },
              { key: "DUE", label: "Due", badge: <Badge tone="warning">{buckets.DUE}</Badge> },
              {
                key: "UPCOMING",
                label: "Upcoming",
                icon: <CalendarClock className="size-4" aria-hidden="true" />,
                badge: <Badge tone="neutral">{buckets.UPCOMING}</Badge>,
              },
              {
                key: "OVERDUE",
                label: "Overdue",
                icon: <AlertTriangle className="size-4" aria-hidden="true" />,
                badge: <Badge tone="danger">{buckets.OVERDUE}</Badge>,
              },
              {
                key: "COMPLETED",
                label: "Completed",
                icon: <CheckCircle2 className="size-4" aria-hidden="true" />,
                badge: <Badge tone="success">{buckets.COMPLETED}</Badge>,
              },
              {
                key: "ESCALATED",
                label: "Escalated",
                badge: <Badge tone="warning">{buckets.ESCALATED}</Badge>,
              },
            ]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="PM schedule"
          description={
            wideScope
              ? "Hospital-wide queue. Assign visits to BME staff or technicians."
              : role === "DEPT_HOD"
                ? "Schedules for assets in your department."
                : "Schedules assigned to you plus unassigned visits."
          }
          action={<Badge tone="clinical">{filtered.length} shown</Badge>}
        />
        <CardBody className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[230px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search code, equipment, department or assignee…"
                className={`${inputClass} pl-9`}
                aria-label="Search PM schedules"
              />
            </div>
            {wideScope ? (
              <select
                value={departmentFilter}
                onChange={(event) => setDepartmentFilter(event.target.value)}
                className={`${selectClass} w-auto`}
                aria-label="Filter by department"
              >
                <option value="ALL">All departments</option>
                {data.departments.map((department) => (
                  <option key={department.department_id} value={department.department_id}>
                    {department.dept_name}
                  </option>
                ))}
              </select>
            ) : null}
            <select
              value={assigneeFilter}
              onChange={(event) => setAssigneeFilter(event.target.value)}
              className={`${selectClass} w-auto`}
              aria-label="Filter by assignee"
            >
              <option value="ALL">Any assignee</option>
              <option value="UNASSIGNED">Unassigned</option>
              {staff.map((user) => (
                <option key={user.user_id} value={user.user_id}>
                  {user.full_name}
                </option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={CalendarCheck}
              title={data.loading ? "Loading PM schedules…" : "Nothing in this queue"}
              description={
                data.loading
                  ? "Reading trigger-generated pm_schedules rows."
                  : "PM rows are generated by the database trigger when an asset is registered — never inserted manually."
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Asset</th>
                    <th className="px-3 py-2.5">Scheduled</th>
                    <th className="px-3 py-2.5">Bucket</th>
                    <th className="px-3 py-2.5">Risk</th>
                    <th className="px-3 py-2.5">Assignee</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((schedule) => {
                    const bucket = scheduleBucket(schedule);
                    const log = logBySchedule.get(schedule.schedule_id);
                    const completed = bucket === "COMPLETED";
                    return (
                      <tr key={schedule.schedule_id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5">
                          <p className="font-mono text-xs font-bold text-clinical-700">
                            {schedule.asset?.permanent_asset_code ?? "—"}
                          </p>
                          <p className="mt-0.5 font-semibold text-slate-800">
                            {schedule.catalog?.equipment_name ?? "Unknown asset"}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {schedule.department?.dept_name ?? "No department"}
                            {schedule.asset ? ` · ${OPERATIONAL_LABELS[schedule.asset.operational_status]}` : ""}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">
                          <p className="font-semibold text-slate-800">{formatDate(schedule.scheduled_date)}</p>
                          {completed && log ? (
                            <p className="text-[11px] text-emerald-700">Completed {formatDate(log.performed_at)}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5">{bucketBadge(bucket)}</td>
                        <td className="px-3 py-2.5">
                          {schedule.asset ? (
                            <Badge tone={RISK_TONES[schedule.asset.risk_level]}>
                              {RISK_LABELS[schedule.asset.risk_level]}
                            </Badge>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {canAssign && !completed ? (
                            <select
                              value={schedule.assigned_to ?? ""}
                              onChange={(event) => void handleAssign(schedule, event.target.value)}
                              className={`${selectClass} min-w-[150px]`}
                              aria-label={`Assign ${schedule.asset?.permanent_asset_code ?? "schedule"}`}
                            >
                              <option value="">Unassigned</option>
                              {staff.map((user) => (
                                <option key={user.user_id} value={user.user_id}>
                                  {user.full_name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-xs text-slate-600">{schedule.assignee?.full_name ?? "Unassigned"}</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {canComplete && !completed && bucket !== "ESCALATED_TO_BREAKDOWN" ? (
                            <Button size="sm" onClick={() => setCompleteTarget(schedule)}>
                              Complete PM
                            </Button>
                          ) : (
                            <Badge tone={PM_SCHEDULE_TONES[schedule.status]}>
                              {bucket === "ESCALATED_TO_BREAKDOWN" ? "Escalated" : "Recorded"}
                            </Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {!canComplete ? (
            <Banner tone="info" title="Read-only PM queue">
              Completing a PM visit is limited to BME_STAFF and BME_ENGINEER. Assigning visits is limited to
              BME_ENGINEER, HOSPITAL_ADMIN and SUPER_ADMIN.
            </Banner>
          ) : null}
        </CardBody>
      </Card>

      {completeTarget && hospitalId ? (
        <CompletePmModal
          hospitalId={hospitalId}
          schedule={completeTarget}
          onClose={() => setCompleteTarget(null)}
          onSubmit={async (input) => {
            const ticketId = await data.completePm({
              schedule: completeTarget,
              performedAt: input.performedAt,
              checklist: input.checklist,
              remarks: input.remarks,
              reportPath: input.reportPath,
              faultDetected: input.faultDetected,
              faultDescription: input.faultDescription,
            });
            setFeedback({
              tone: "success",
              message: ticketId
                ? "PM recorded. A linked breakdown service call was created and the asset is under maintenance."
                : "PM completion recorded in pm_logs. Schedule marked COMPLETED.",
            });
          }}
        />
      ) : null}
    </div>
  );
}
