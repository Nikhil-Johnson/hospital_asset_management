import { jsPDF } from "jspdf";
import * as XLSX from "xlsx";

export type ExportColumn = {
  key: string;
  label: string;
  align?: "left" | "right";
  /** Relative column width in the PDF table. Defaults to 1. */
  weight?: number;
};

export type ExportKpi = { label: string; value: string | number; hint?: string };

export type ReportExportMeta = {
  /** Filename without extension, e.g. RPT-01_asset-register_2026-12-11 */
  fileBase: string;
  code: string;
  title: string;
  hospital: string;
  subtitle?: string;
  note?: string;
  columns: ExportColumn[];
  rows: Array<Record<string, string | number>>;
  kpis: ExportKpi[];
  chartData?: Array<Record<string, string | number>>;
  chartImage?: string | null;
  generatedAt?: Date;
};

const CLINICAL = { r: 15, g: 118, b: 110 };
const SLATE = { r: 71, g: 85, b: 105 };
const TEXT = { r: 15, g: 23, b: 42 };

function stamp(meta: ReportExportMeta): string {
  return (meta.generatedAt ?? new Date()).toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function cellText(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

function csvCell(value: string | number | null | undefined): string {
  const text = cellText(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** CSV: report metadata + KPI block + the same table shown on screen. */
export function exportReportCsv(meta: ReportExportMeta) {
  const lines: string[] = [];
  lines.push(`${meta.code} · ${meta.title}`);
  lines.push(meta.hospital);
  if (meta.subtitle) lines.push(meta.subtitle);
  lines.push(`Generated: ${stamp(meta)}`);
  lines.push("");
  lines.push(["KPI", "Value", "Context"].map(csvCell).join(","));
  for (const kpi of meta.kpis) {
    lines.push([kpi.label, kpi.value, kpi.hint ?? ""].map(csvCell).join(","));
  }
  lines.push("");
  lines.push(meta.columns.map((column) => csvCell(column.label)).join(","));
  for (const row of meta.rows) {
    lines.push(meta.columns.map((column) => csvCell(row[column.key])).join(","));
  }
  if (meta.note) {
    lines.push("");
    lines.push(csvCell(meta.note));
  }

  download(
    new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8;" }),
    `${meta.fileBase}.csv`,
  );
}

/** XLSX: Report sheet (meta + KPIs + table) and an optional Chart data sheet. */
export function exportReportXlsx(meta: ReportExportMeta) {
  const aoa: Array<Array<string | number>> = [
    [`${meta.code} · ${meta.title}`],
    [meta.hospital],
    ...(meta.subtitle ? [[meta.subtitle]] : []),
    [`Generated: ${stamp(meta)}`],
    [],
    ["KPI", "Value", "Context"],
    ...meta.kpis.map((kpi) => [kpi.label, kpi.value, kpi.hint ?? ""]),
    [],
    meta.columns.map((column) => column.label),
    ...meta.rows.map((row) => meta.columns.map((column) => cellText(row[column.key]))),
  ];
  if (meta.note) aoa.push([], [meta.note]);

  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  sheet["!cols"] = meta.columns.map((column) => ({
    wch: Math.max(14, Math.min(46, column.label.length + 8)),
  }));

  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Report");

  if (meta.chartData && meta.chartData.length > 0) {
    const chartSheet = XLSX.utils.json_to_sheet(meta.chartData);
    XLSX.utils.book_append_sheet(book, chartSheet, "Chart data");
  }

  XLSX.writeFile(book, `${meta.fileBase}.xlsx`);
}

function fitText(doc: jsPDF, text: string, maxWidth: number): string {
  if (doc.getTextWidth(text) <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && doc.getTextWidth(`${cut}…`) > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

/** Landscape A4 PDF: branded header, KPI strip, optional chart capture and a paginated table. */
export function exportReportPdf(meta: ReportExportMeta) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 32;
  const contentWidth = pageWidth - margin * 2;
  const generated = stamp(meta);

  function drawFirstBanner() {
    doc.setFillColor(CLINICAL.r, CLINICAL.g, CLINICAL.b);
    doc.rect(0, 0, pageWidth, 64, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(fitText(doc, meta.title, contentWidth - 110), margin, 30);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(`${meta.hospital}${meta.subtitle ? ` · ${meta.subtitle}` : ""}`, margin, 46);
    doc.setFontSize(8);
    doc.text(`Generated ${generated}`, margin, 57);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(meta.code, pageWidth - margin, 30, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text("BMAMMS", pageWidth - margin, 46, { align: "right" });
  }

  function drawContinuationBanner() {
    doc.setFillColor(241, 245, 249);
    doc.rect(0, 0, pageWidth, 30, "F");
    doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(fitText(doc, `${meta.code} · ${meta.title}`, contentWidth - 80), margin, 20);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(SLATE.r, SLATE.g, SLATE.b);
    doc.text("continued", pageWidth - margin, 20, { align: "right" });
  }

  drawFirstBanner();

  let y = 82;

  // KPI strip
  const kpis = meta.kpis.slice(0, 4);
  if (kpis.length > 0) {
    const gap = 8;
    const boxWidth = (contentWidth - gap * (kpis.length - 1)) / kpis.length;
    const boxHeight = 46;
    kpis.forEach((kpi, index) => {
      const x = margin + index * (boxWidth + gap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, y, boxWidth, boxHeight, 4, 4, "FD");
      doc.setTextColor(SLATE.r, SLATE.g, SLATE.b);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.5);
      doc.text(fitText(doc, kpi.label.toUpperCase(), boxWidth - 10), x + 5, y + 12);
      doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
      let size = 13;
      doc.setFontSize(size);
      const value = cellText(kpi.value);
      while (size > 7 && doc.getTextWidth(value) > boxWidth - 10) {
        size -= 0.5;
        doc.setFontSize(size);
      }
      doc.text(fitText(doc, value, boxWidth - 10), x + 5, y + 30);
      if (kpi.hint) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6);
        doc.setTextColor(SLATE.r, SLATE.g, SLATE.b);
        doc.text(fitText(doc, kpi.hint, boxWidth - 10), x + 5, y + 40);
      }
    });
    y += boxHeight + 12;
  }

  // Chart capture
  if (meta.chartImage) {
    const chartWidth = Math.min(contentWidth, 330);
    const chartHeight = 150;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, chartWidth, chartHeight, 4, 4, "D");
    try {
      doc.addImage(meta.chartImage, "PNG", margin + 2, y + 2, chartWidth - 4, chartHeight - 4);
      y += chartHeight + 12;
    } catch {
      // A failed capture must never block the PDF table.
    }
  }

  const weights = meta.columns.map((column) => column.weight ?? 1);
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const colWidths = weights.map((weight) => (contentWidth * weight) / weightTotal);
  const colX = colWidths.reduce<number[]>((acc, _width, index) => {
    acc.push(index === 0 ? margin : acc[index - 1]! + colWidths[index - 1]!);
    return acc;
  }, []);

  const rowHeight = 16;

  function drawTableHeader() {
    doc.setFillColor(CLINICAL.r, CLINICAL.g, CLINICAL.b);
    doc.rect(margin, y, contentWidth, rowHeight, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    meta.columns.forEach((column, index) => {
      const width = colWidths[index]!;
      const right = column.align === "right";
      doc.text(
        fitText(doc, column.label.toUpperCase(), width - 8),
        right ? colX[index]! + width - 4 : colX[index]! + 4,
        y + 10.5,
        { align: right ? "right" : "left" },
      );
    });
    y += rowHeight;
  }

  drawTableHeader();

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);

  meta.rows.forEach((row, rowIndex) => {
    if (y + rowHeight > pageHeight - margin - 18) {
      doc.addPage();
      drawContinuationBanner();
      y = 44;
      drawTableHeader();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
    }

    if (rowIndex % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowHeight, "F");
    }
    doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
    meta.columns.forEach((column, index) => {
      const width = colWidths[index]!;
      const right = column.align === "right";
      doc.text(
        fitText(doc, cellText(row[column.key]), width - 8),
        right ? colX[index]! + width - 4 : colX[index]! + 4,
        y + 10.5,
        { align: right ? "right" : "left" },
      );
    });
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + rowHeight, margin + contentWidth, y + rowHeight);
    y += rowHeight;
  });

  if (meta.note) {
    if (y + 30 > pageHeight - margin) {
      doc.addPage();
      drawContinuationBanner();
      y = 44;
    }
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7.5);
    doc.setTextColor(SLATE.r, SLATE.g, SLATE.b);
    doc.text(doc.splitTextToSize(meta.note, contentWidth), margin, y + 14);
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text(`${meta.code} · BMAMMS · Phase 1`, margin, pageHeight - 16);
    doc.text(`Page ${page} of ${pages} · ${generated}`, pageWidth - margin, pageHeight - 16, {
      align: "right",
    });
  }

  doc.save(`${meta.fileBase}.pdf`);
}
