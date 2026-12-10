import { useMemo, useState } from "react";
import { Gauge, Plus, RefreshCw, Search } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCalibrationData, type CalibrationWithRefs } from "@/hooks/useCalibrationData";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button, inputClass } from "@/components/ui/Form";
import { SummaryTile } from "@/components/ui/SummaryTile";
import { Tabs } from "@/components/ui/Tabs";
import { DocumentLink } from "@/components/documents/DocumentLink";
import { ROLE_LABELS } from "@/config/navigation";
import { formatDate } from "@/lib/format";
import { RecordCalibrationModal } from "@/pages/calibration/RecordCalibrationModal";

type CalibrationBucket = "SCHEDULED" | "DUE" | "OVERDUE" | "COMPLETED";

const DAY_MS = 86_400_000;

function bucketFor(record: CalibrationWithRefs): Exclude<CalibrationBucket, "COMPLETED"> {
  if (!record.next_due_date) return "SCHEDULED";
  const due = new Date(`${record.next_due_date}T23:59:59`).getTime();
  if (Number.isNaN(due)) return "SCHEDULED";
  const days = Math.ceil((due - Date.now()) / DAY_MS);
  if (days < 0) return "OVERDUE";
  if (days <= 30) return "DUE";
  return "SCHEDULED";
}

function bucketBadge(bucket: Exclude<CalibrationBucket, "COMPLETED">) {
  if (bucket === "OVERDUE") return <Badge tone="danger">Overdue</Badge>;
  if (bucket === "DUE") return <Badge tone="warning">Due</Badge>;
  return <Badge tone="success">Scheduled</Badge>;
}

export function CalibrationPage() {
  const { appUser, role, hospitalId } = useAuth();
  const data = useCalibrationData(hospitalId, appUser);

  const [tab, setTab] = useState<CalibrationBucket>("COMPLETED");
  const [search, setSearch] = useState("");
  const [recordOpen, setRecordOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; message: string } | null>(null);

  const canRecord = role === "BME_STAFF" || role === "BME_ENGINEER";

  const counts = useMemo(() => {
    const next = { SCHEDULED: 0, DUE: 0, OVERDUE: 0, COMPLETED: data.records.length };
    for (const record of data.records) next[bucketFor(record)] += 1;
    return next;
  }, [data.records]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return data.records.filter((record) => {
      if (tab !== "COMPLETED" && bucketFor(record) !== tab) return false;
      if (!term) return true;
      return [
        record.asset?.permanent_asset_code,
        record.catalog?.equipment_name,
        record.catalog?.model_no,
        record.certificate_no,
        record.agency?.vendor_name,
        record.department?.dept_name,
      ]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term));
    });
  }, [data.records, search, tab]);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900">Calibration Tracking</h1>
            <Badge tone="clinical">Stage 4</Badge>
            {role ? <Badge tone="neutral">{ROLE_LABELS[role]}</Badge> : null}
          </div>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Certificates, calibration labs and next-due tracking. Due dates are derived from the asset cycle; certificate
            PDFs open through signed URLs from the private bucket.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void data.refresh()}
            disabled={data.loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-clinical-300 hover:text-clinical-700 disabled:opacity-60"
          >
            <RefreshCw className={`size-3.5 ${data.loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          {canRecord ? (
            <Button size="sm" icon={<Plus className="size-3.5" aria-hidden="true" />} onClick={() => setRecordOpen(true)}>
              Record calibration
            </Button>
          ) : null}
        </div>
      </header>

      {data.error ? (
        <Banner tone="danger" title="Calibration records could not be loaded">
          {data.error}
        </Banner>
      ) : null}
      {feedback ? (
        <Banner tone={feedback.tone} onDismiss={() => setFeedback(null)}>
          {feedback.message}
        </Banner>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile label="Completed records" value={counts.COMPLETED} hint="Every certificate logged" tone="success" />
        <SummaryTile label="Scheduled" value={counts.SCHEDULED} hint="Next due beyond 30 days" />
        <SummaryTile label="Due" value={counts.DUE} hint="Next due within 30 days" tone="warning" />
        <SummaryTile label="Overdue" value={counts.OVERDUE} hint="Past next_due_date" tone="danger" />
      </div>

      <Card>
        <CardBody className="py-0">
          <Tabs
            ariaLabel="Calibration buckets"
            active={tab}
            onChange={setTab}
            tabs={[
              {
                key: "COMPLETED",
                label: "Completed",
                icon: <Gauge className="size-4" aria-hidden="true" />,
                badge: <Badge tone="success">{counts.COMPLETED}</Badge>,
              },
              {
                key: "SCHEDULED",
                label: "Scheduled",
                badge: <Badge tone="success">{counts.SCHEDULED}</Badge>,
              },
              { key: "DUE", label: "Due", badge: <Badge tone="warning">{counts.DUE}</Badge> },
              { key: "OVERDUE", label: "Overdue", badge: <Badge tone="danger">{counts.OVERDUE}</Badge> },
            ]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Calibration register"
          description="Completed shows the full certificate history. Scheduled / Due / Overdue describe the next calibration action."
          action={<Badge tone="clinical">{filtered.length} shown</Badge>}
        />
        <CardBody className="space-y-3">
          <div className="relative max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search code, equipment, certificate or lab…"
              className={`${inputClass} pl-9`}
              aria-label="Search calibration records"
            />
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Gauge}
              title={data.loading ? "Loading calibration records…" : "No calibration records in this bucket"}
              description={
                data.loading
                  ? "Reading calibration_records with your role scope."
                  : canRecord
                    ? "Record a calibration certificate to start the next-due clock."
                    : "BME staff record calibration certificates."
              }
              action={
                canRecord && data.records.length === 0 ? (
                  <Button size="sm" onClick={() => setRecordOpen(true)}>
                    Record the first calibration
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Asset</th>
                    <th className="px-3 py-2.5">Lab</th>
                    <th className="px-3 py-2.5">Calibrated</th>
                    <th className="px-3 py-2.5">Next due</th>
                    <th className="px-3 py-2.5">Bucket</th>
                    <th className="px-3 py-2.5">Certificate</th>
                    <th className="px-3 py-2.5">Logged by</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((record) => {
                    const bucket = bucketFor(record);
                    return (
                      <tr key={record.calibration_id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5">
                          <p className="font-mono text-xs font-bold text-clinical-700">
                            {record.asset?.permanent_asset_code ?? "—"}
                          </p>
                          <p className="mt-0.5 font-semibold text-slate-800">
                            {record.catalog?.equipment_name ?? "—"}
                          </p>
                          <p className="text-[11px] text-slate-500">{record.department?.dept_name ?? "—"}</p>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">
                          {record.agency?.vendor_name ?? "—"}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">{formatDate(record.calibrated_date)}</td>
                        <td className="px-3 py-2.5 text-xs font-semibold text-slate-800">
                          {formatDate(record.next_due_date)}
                        </td>
                        <td className="px-3 py-2.5">{bucketBadge(bucket)}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-mono text-[11px] text-slate-600">{record.certificate_no ?? "—"}</p>
                          <DocumentLink path={record.certificate_url} label="View certificate" />
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">{record.logger?.full_name ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {!canRecord ? (
            <Banner tone="info" title="Read-only calibration register">
              Recording calibration certificates is limited to BME_STAFF and BME_ENGINEER. The register stays visible for
              department HODs, technicians and admins.
            </Banner>
          ) : null}
        </CardBody>
      </Card>

      {recordOpen && hospitalId ? (
        <RecordCalibrationModal
          hospitalId={hospitalId}
          assets={data.assets}
          catalogs={data.catalogs}
          agencies={data.agencies}
          onClose={() => setRecordOpen(false)}
          onSubmit={async (input) => {
            await data.recordCalibration(input);
            setFeedback({
              tone: "success",
              message: "Calibration recorded and next-due status stored.",
            });
          }}
        />
      ) : null}
    </div>
  );
}
