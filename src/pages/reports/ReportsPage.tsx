import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useReportsData } from "@/hooks/useReportsData";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Form";
import { SummaryTile } from "@/components/ui/SummaryTile";
import { ROLE_LABELS } from "@/config/navigation";
import { exportReportCsv, exportReportPdf, exportReportXlsx } from "@/lib/exports";
import { friendlyError } from "@/lib/errors";
import { todayIso } from "@/lib/format";
import { ReportChartView } from "@/pages/reports/ReportChart";
import {
  REPORT_CATEGORIES,
  REPORT_CATEGORY_TONES,
  REPORT_DEFINITIONS,
} from "@/pages/reports/reportDefinitions";

type ExportKind = "csv" | "xlsx" | "pdf";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function ReportsPage() {
  const { appUser, role, hospitalId } = useAuth();
  const { data, loading, error, refresh } = useReportsData(hospitalId, appUser);
  const [params, setParams] = useSearchParams();
  const chartRef = useRef<HTMLDivElement>(null);
  const [busyExport, setBusyExport] = useState<ExportKind | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const selectedCode = params.get("report") ?? REPORT_DEFINITIONS[0]!.code;
  const definition =
    REPORT_DEFINITIONS.find((entry) => entry.code === selectedCode) ?? REPORT_DEFINITIONS[0]!;
  const result = data ? definition.build(data) : null;

  function selectReport(code: string) {
    const next = new URLSearchParams(params);
    next.set("report", code);
    setParams(next, { replace: true });
  }

  function fileBase(): string {
    return `${definition.code}_${slugify(definition.title)}_${todayIso()}`;
  }

  function baseMeta() {
    return {
      fileBase: fileBase(),
      code: definition.code,
      title: definition.title,
      hospital: data?.hospital?.name ?? "Govt. Medical College Hospital",
      subtitle: data ? `Scope: ${data.scope.label}` : undefined,
      note: result?.note,
      columns: result?.columns ?? [],
      rows: result?.rows ?? [],
      kpis: result?.kpis ?? [],
      chartData: result?.chart?.data,
    };
  }

  async function captureChartImage(): Promise<string | null> {
    const host = chartRef.current;
    if (!host) return null;
    const svg = host.querySelector("svg");
    if (!svg) return null;

    const rect = svg.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return null;

    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(rect.width));
    clone.setAttribute("height", String(rect.height));
    clone.setAttribute("viewBox", `0 0 ${rect.width} ${rect.height}`);
    clone.style.fontFamily = '"Segoe UI", Arial, sans-serif';
    clone.style.background = "#ffffff";

    const xml = new XMLSerializer().serializeToString(clone);
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
    const image = new Image();

    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("The chart could not be rasterised for the PDF."));
      image.src = url;
    });

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(rect.width * scale));
    canvas.height = Math.max(1, Math.round(rect.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  }

  async function handleExport(kind: ExportKind) {
    if (!result) return;
    setBusyExport(kind);
    setExportError(null);
    try {
      if (kind === "csv") {
        exportReportCsv(baseMeta());
      } else if (kind === "xlsx") {
        exportReportXlsx(baseMeta());
      } else {
        const chartImage = await captureChartImage().catch(() => null);
        exportReportPdf({ ...baseMeta(), chartImage });
      }
    } catch (cause) {
      setExportError(friendlyError(cause));
    } finally {
      setBusyExport(null);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900">Reports &amp; Analytics</h1>
            {role ? <Badge tone="neutral">{ROLE_LABELS[role]}</Badge> : null}
            <Badge tone="clinical">
              <ShieldCheck className="size-3" aria-hidden="true" />
              Read-only
            </Badge>
            {data ? (
              <Badge tone={data.scope.mode === "department" ? "info" : "success"}>
                {data.scope.mode === "department" ? `Scoped · ${data.scope.label}` : "Hospital-wide"}
              </Badge>
            ) : null}
          </div>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Thirteen cross-module reports built from the live Phase-1 schema. Every report exports to PDF,
            Excel and CSV without writing to the database.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-clinical-300 hover:text-clinical-700 disabled:opacity-60"
        >
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh data
        </button>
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

      <div className="grid gap-4 lg:grid-cols-[290px_1fr]">
        <aside className="space-y-3 self-start lg:sticky lg:top-20">
          <Card>
            <CardHeader
              title="Report library"
              description="RPT-01 … RPT-13"
              action={<Badge tone="neutral">{REPORT_DEFINITIONS.length}</Badge>}
            />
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
                                <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                  {entry.code}
                                </span>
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
              title={`${definition.code} · ${definition.title}`}
              description={definition.description}
              action={
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={REPORT_CATEGORY_TONES[definition.category]}>{definition.category}</Badge>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busyExport === "csv"}
                    disabled={!result || busyExport !== null}
                    icon={<Download className="size-3.5" aria-hidden="true" />}
                    onClick={() => void handleExport("csv")}
                  >
                    CSV
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busyExport === "xlsx"}
                    disabled={!result || busyExport !== null}
                    icon={<FileSpreadsheet className="size-3.5" aria-hidden="true" />}
                    onClick={() => void handleExport("xlsx")}
                  >
                    Excel
                  </Button>
                  <Button
                    size="sm"
                    loading={busyExport === "pdf"}
                    disabled={!result || busyExport !== null}
                    icon={<FileText className="size-3.5" aria-hidden="true" />}
                    onClick={() => void handleExport("pdf")}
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
                      : "Your role has no rows in this hospital scope yet."
                  }
                />
              </CardBody>
            </Card>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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
                    description="Rendered with Recharts; the PDF export rasterises this chart."
                    action={<Badge tone="neutral">{result.chart.data.length} categories</Badge>}
                  />
                  <CardBody>
                    <div ref={chartRef} className="rounded-lg bg-white">
                      <ReportChartView chart={result.chart} />
                    </div>
                  </CardBody>
                </Card>
              ) : null}

              <Card>
                <CardHeader
                  title="Detail"
                  description={
                    result.note ?? "Rows are the same dataset used by the CSV, Excel and PDF exports."
                  }
                  action={<Badge tone="clinical">{result.rows.length} rows</Badge>}
                />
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
                                    column.align === "right" ? "text-right tabular-nums" : ""
                                  }`}
                                >
                                  {row[column.key] ?? "—"}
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
