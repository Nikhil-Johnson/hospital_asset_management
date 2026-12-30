import { useHospitalScope } from "@/context/HospitalScopeContext";
import { RefreshButton } from "@/components/ui/RefreshButton";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useReportsData } from "@/hooks/useReportsData";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Form";
import { SummaryTile } from "@/components/ui/SummaryTile";
import { exportReportCsv, exportReportPdf, exportReportXlsx, reportCell } from "@/lib/exports";
import { friendlyError } from "@/lib/errors";
import { todayIso } from "@/lib/format";
import { ReportChartView } from "@/pages/reports/ReportChart";
import {
  combinedReport,
  REPORT_CATEGORIES,
  REPORT_DEFINITIONS,
} from "@/pages/reports/reportDefinitions";

type ExportKind = "csv" | "xlsx" | "pdf";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function ReportsPage() {
  const { isAllHospitals, hospitals, activeHospitalId } = useHospitalScope();
  const [filter, setFilter] = useState(activeHospitalId);
  return <ReportView key={filter} hospitalId={filter} selector={isAllHospitals && (
    <label className="flex min-w-0 items-center gap-2 text-sm">Hospital
      <select className="h-9 min-w-0 max-w-[50vw] rounded-lg border border-stone-200 bg-white/85 px-2 py-2 text-sm" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="ALL">All hospitals</option>
        {hospitals.map(h => <option key={h.hospital_id} value={h.hospital_id}>{h.code} · {h.name}</option>)}
      </select>
    </label>)} />;
}

function ReportView({ hospitalId, selector }: { hospitalId: string; selector: React.ReactNode }) {
  const { appUser } = useAuth();
  const { hospitals } = useHospitalScope();
  const { data, loading, error, refresh } = useReportsData(hospitalId, appUser);
  const [params, setParams] = useSearchParams();
  const [busyExport, setBusyExport] = useState<ExportKind | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const selectedCode = params.get("report") ?? REPORT_DEFINITIONS[0]!.code;
  const definition =
    REPORT_DEFINITIONS.find((entry) => entry.code === selectedCode) ?? REPORT_DEFINITIONS[0]!;
  const result = data ? hospitalId === "ALL" ? combinedReport(definition, data, hospitals) : definition.build(data) : null;

  function selectReport(code: string) {
    const next = new URLSearchParams(params);
    next.set("report", code);
    setParams(next, { replace: true });
  }

  function fileBase(): string {
    return `${slugify(definition.title)}-${todayIso()}`;
  }

  function baseMeta() {
    return {
      fileBase: fileBase(),
      pdfSections: result?.pdfSections,
      title: definition.title,
      hospital: data?.hospital?.name ?? "All Hospitals",
      subtitle: hospitalId === "ALL" ? undefined : data ? `Scope: ${data.scope.mode === "hospital" ? "Hospital-wide" : data.scope.label}` : undefined,
      note: result?.note,
      columns: result?.columns ?? [],
      rows: result?.rows ?? [],
      kpis: result?.kpis ?? [],
      chartData: result?.chart?.data.map(row => {
        const chart = result.chart!;
        return Object.fromEntries([
          ["Category", reportCell(row[chart.xKey])],
          ...chart.series.map(series => [series.label, reportCell(row[series.key])]),
        ]);
      }),
    };
  }

  function handleExport(kind: ExportKind) {
    if (!result) return;
    setBusyExport(kind);
    setExportError(null);
    try {
      if (kind === "csv") {
        exportReportCsv(baseMeta());
      } else if (kind === "xlsx") {
        exportReportXlsx(baseMeta());
      } else {
        exportReportPdf(baseMeta());
      }
    } catch (cause) {
      setExportError(friendlyError(cause));
    } finally {
      setBusyExport(null);
    }
  }

  return (
    <div data-refresh-scope className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">Reports &amp; Analytics</h1>
          {data && <p className="mt-1 text-sm text-stone-500">{data.scope.label}</p>}
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {selector}
          <RefreshButton onRefresh={refresh} disabled={loading} label="Refresh data" />
        </div>
      </header>

      {error ? (
        <Banner tone="danger" title="Reporting data could not be loaded">
          {error}
        </Banner>
      ) : null}
      {exportError ? (
        <Banner tone="danger" title="Export failed" onDismiss={() => setExportError(null)}>
          {exportError}
        </Banner>
      ) : null}

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[290px_minmax(0,1fr)]">
        <aside className="space-y-3 self-start lg:sticky lg:top-4">
          <Card>
            <CardHeader title="Report library" />
            <CardBody className="space-y-4">
              {REPORT_CATEGORIES.map((category) => {
                const entries = REPORT_DEFINITIONS.filter((entry) => entry.category === category);
                if (entries.length === 0) return null;
                return (
                  <div key={category}>
                    <p className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                      {category}
                    </p>
                    <ul className="space-y-1">
                      {entries.map((entry) => {
                        const Icon = entry.icon;
                        const active = entry.code === definition.code;
                        return (
                          <li key={entry.code}>
                            <button
                              type="button"
                              onClick={() => selectReport(entry.code)}
                              className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left transition ${
                                active
                                  ? "bg-clinical-50 text-clinical-900 ring-1 ring-inset ring-clinical-200"
                                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                              }`}
                            >
                              <Icon
                                className={`mt-0.5 size-4 shrink-0 ${active ? "text-clinical-600" : "text-slate-400"}`}
                                aria-hidden="true"
                              />
                              <span className="min-w-0">
                                <span className="block text-xs font-semibold leading-snug">{entry.title}</span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </CardBody>
          </Card>
        </aside>

        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader
              title={definition.title}
              description={definition.description}
              action={
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busyExport === "csv"}
                    disabled={!result || busyExport !== null}
                    icon={<Download className="size-3.5" aria-hidden="true" />}
                    onClick={() => handleExport("csv")}
                  >
                    CSV
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busyExport === "xlsx"}
                    disabled={!result || busyExport !== null}
                    icon={<FileSpreadsheet className="size-3.5" aria-hidden="true" />}
                    onClick={() => handleExport("xlsx")}
                  >
                    Excel
                  </Button>
                  <Button
                    size="sm"
                    loading={busyExport === "pdf"}
                    disabled={!result || busyExport !== null}
                    icon={<FileText className="size-3.5" aria-hidden="true" />}
                    onClick={() => handleExport("pdf")}
                  >
                    PDF
                  </Button>
                </div>
              }
            />
          </Card>

          {!result ? (
            <Card>
              <CardBody>
                <EmptyState
                  icon={BarChart3}
                  title={loading ? "Building the reporting dataset…" : "No reporting data"}
                  description={
                    loading
                      ? "Reading the 21 operational tables once and sharing them across all reports."
                      : "No records are available for this report."
                  }
                />
              </CardBody>
            </Card>
          ) : (
            <>
              <div className="kpi-strip lg:max-xl:grid-flow-row lg:max-xl:grid-cols-2 lg:max-xl:grid-rows-none">
                {result.kpis.map((kpi) => (
                  <SummaryTile
                    key={kpi.label}
                    label={kpi.label}
                    value={kpi.value}
                    hint={kpi.hint}
                    tone={kpi.tone ?? "clinical"}
                  />
                ))}
              </div>

              {result.chart ? (
                <Card>
                  <CardHeader
                    title="Visual summary"
                    description="Interactive view of the report data."
                  />
                  <CardBody>
                    <div className="h-[300px] w-full min-w-0">
                      <ReportChartView chart={result.chart} />
                    </div>
                  </CardBody>
                </Card>
              ) : null}

              <Card>
                <CardHeader title="Detail" />
                <CardBody>
                  {result.rows.length === 0 ? (
                    <EmptyState
                      icon={BarChart3}
                      title="No rows for this report"
                      description="Once the underlying module has data, this table and its exports populate automatically."
                    />
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-100">
                      <table className="min-w-full text-sm">
                        <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          <tr>
                            {result.columns.map((column) => (
                              <th
                                key={column.key}
                                className={`whitespace-nowrap px-3 py-2.5 ${
                                  column.align === "right" ? "text-right" : ""
                                }`}
                              >
                                {column.label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {result.rows.map((row, rowIndex) => (
                            <tr
                              key={rowIndex}
                              className="hover:bg-slate-50/70"
                            >
                              {result.columns.map((column) => (
                                <td
                                  key={column.key}
                                  className={`px-3 py-2 text-xs text-slate-700 ${
                                    column.align === "right" ? "text-right whitespace-nowrap tabular-nums" : ""
                                  }`}
                                >
                                  {reportCell(row[column.key])}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {result.note ? (
                    <p className="mt-3 text-[11px] leading-relaxed text-slate-500">{result.note}</p>
                  ) : null}
                </CardBody>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
