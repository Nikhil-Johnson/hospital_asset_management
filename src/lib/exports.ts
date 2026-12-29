import { labelOrHumanize } from "@/lib/display";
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
  fileBase: string;
  title: string;
  hospital: string;
  subtitle?: string;
  note?: string;
  columns: ExportColumn[];
  rows: Array<Record<string, string | number>>;
  kpis: ExportKpi[];
  chartData?: Array<Record<string, string | number>>;
  pdfSections?: { title: string; rows: ReportExportMeta["rows"] }[];
  generatedAt?: Date;
};

function stamp(meta: ReportExportMeta): string {
  return (meta.generatedAt ?? new Date()).toLocaleString("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function reportCell(value: string | number | null | undefined): string | number {
  if (typeof value === "number") return Number.isFinite(value) ? value : "Not set";
  return value?.trim().replace(/\s*[\u2013\u2014]\s*/g, " - ") || "Not set";
}

// jsPDF's built-in Helvetica lacks the rupee and arrow glyphs.
function pdfText(value: string | number | null | undefined): string {
  return String(reportCell(value))
    .replace(/(?:₹|\bINR\b)\s*/g, "Rs. ")
    .replace(/→/g, " to ")
    .replace(/−/g, "-")
    .replace(/\b(?:[A-Z]+(?:_[A-Z]+)+|[a-z]+(?:_[a-z]+)+)\b/g, token => labelOrHumanize(token))
    .replace(/\s+/g, " ");
}

function csvCell(value: string | number | null | undefined): string {
  const text = String(reportCell(value));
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
  lines.push(csvCell(meta.title));
  lines.push(csvCell(meta.hospital));
  if (meta.subtitle) lines.push(csvCell(meta.subtitle));
  lines.push(csvCell(`Generated: ${stamp(meta)}`));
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
    [meta.title],
    [meta.hospital],
    ...(meta.subtitle ? [[meta.subtitle]] : []),
    [`Generated: ${stamp(meta)}`],
    [],
    ["KPI", "Value", "Context"],
    ...meta.kpis.map((kpi) => [kpi.label, kpi.value, kpi.hint ?? ""]),
    [],
    meta.columns.map((column) => column.label),
    ...meta.rows.map((row) => meta.columns.map((column) => reportCell(row[column.key]))),
  ];
  if (meta.note) aoa.push([], [meta.note]);

  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  sheet["!cols"] = meta.columns.map((column) => ({
    wch: Math.min(52, meta.rows.reduce((width, row) =>
      Math.max(width, String(reportCell(row[column.key])).length + 2), Math.max(14, column.label.length + 4))),
  }));

  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Report");

  if (meta.chartData && meta.chartData.length > 0) {
    const chartSheet = XLSX.utils.json_to_sheet(meta.chartData);
    XLSX.utils.book_append_sheet(book, chartSheet, "Chart data");
  }

  XLSX.writeFile(book, `${meta.fileBase}.xlsx`);
}

/** Landscape A4. All measurements are in points. */
export function exportReportPdf(meta: ReportExportMeta) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const left = 36;
  const right = doc.internal.pageSize.getWidth() - left;
  const width = right - left;
  const footer = doc.internal.pageSize.getHeight() - 35;
  const bottom = footer - 14;
  const title = pdfText(meta.title);
  const generated = pdfText(stamp(meta));
  const ink = "#141517";
  const muted = "#5B6168";
  const caption = "#666A6E";
  const slate = "#6B7280";
  let y = 0;

  doc.setProperties({ title, author: "BMAMMS" });

  function font(size: number, color: string, bold = false) {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(color);
  }

  function rule(at: number, thickness: number, color: string) {
    doc.setDrawColor(color);
    doc.setLineWidth(thickness);
    doc.line(left, at, right, at);
  }

  function wrap(text: string, available: number): string[] {
    // Leave a little room for differences between PDF viewers' font metrics.
    return doc.splitTextToSize(text, available - 2);
  }

  function pageHeader() {
    font(18, ink, true);
    const titles = wrap(title, width - 84);
    doc.text(titles, left, 42);
    font(8, slate, true);
    doc.text("BMAMMS", right - 6, 41, { align: "right", charSpace: 1.2 });
    font(8.5, muted);
    const details = [meta.hospital, meta.subtitle, `Generated ${generated}`]
      .filter(Boolean).map(pdfText).join("  |  ");
    const lines = wrap(details, width);
    y = 58 + (titles.length - 1) * 21;
    doc.text(lines, left, y);
    y += 12 + (lines.length - 1) * 10;
    rule(y, 0.75, "#1F2933");
  }

  function summary() {
    if (!meta.kpis.length) return;
    const slot = width / meta.kpis.length;
    const available = slot - 22;
    const items = meta.kpis.map(kpi => {
      font(6.5, caption, true);
      const label = wrap(pdfText(kpi.label).toUpperCase(), available);
      font(7, caption);
      const hint = kpi.hint ? wrap(pdfText(kpi.hint), available) : [];
      font(14.5, ink, true);
      const value = pdfText(kpi.value);
      const size = Math.min(14.5, Math.max(10, 14.5 * (available - 3) / doc.getTextWidth(value)));
      doc.setFontSize(size);
      return { label, hint, size, value: wrap(value, available) };
    });
    const valueY = y + 26 + Math.max(...items.map(item => item.label.length)) * 8;
    const hintY = valueY + 13 + (Math.max(...items.map(item => item.value.length)) - 1) * 17;
    const end = hintY + 5 + Math.max(...items.map(item => item.hint.length)) * 8;
    items.forEach((item, i) => {
      const x = left + slot * i;
      if (i) {
        doc.setLineWidth(0.4);
        doc.setDrawColor("#E2E2DE");
        doc.line(x, y + 10, x, end - 10);
      }
      const inset = i ? 11 : 0;
      font(6.5, caption, true);
      doc.text(item.label, x + inset, y + 15);
      font(item.size, ink, true);
      doc.text(item.value, x + inset, valueY);
      font(7, caption);
      if (item.hint.length) doc.text(item.hint, x + inset, hintY);
    });
    y = end;
    rule(y, 0.4, "#D6D6D2");
  }

  const totalWeight = meta.columns.reduce((sum, col) => sum + (col.weight ?? 1), 0);
  let edge = left;
  const columns = meta.columns.map((column, index) => {
    const start = edge;
    edge = index === meta.columns.length - 1 ? right : start + width * (column.weight ?? 1) / totalWeight;
    const align = column.align ?? "left";
    return { ...column, align, x: align === "right" ? edge - 5 : start + 5, available: edge - start - 10 };
  });

  function measure(values: string[], header = false, size = 8) {
    font(size, "#1F2328", header);
    const cells = columns.map((col, i) => wrap(values[i]!, col.available));
    const leading = size * 1.28;
    const height = Math.max(...cells.map(cell => cell.length)) * leading + 11;
    return { cells, header, size, leading, height };
  }

  function drawRow(row: ReturnType<typeof measure>) {
    const { cells, header, size, leading, height } = row;
    if (header) rule(y, 0.35, "#D6D6D2");
    font(size, "#1F2328", header);
    cells.forEach((lines, i) => {
      const { x, align } = columns[i]!;
      const baseline = y + (height - lines.length * leading) / 2 + size;
      lines.forEach((line, j) => doc.text(line, x, baseline + j * leading, { align }));
    });
    y += height;
    rule(y, header ? 0.6 : 0.35, header ? "#2C2E30" : "#E5E5E0");
  }

  pageHeader();
  const pageTop = y;
  summary();
  const heading = measure(columns.map(col => pdfText(col.label)), true);
  font(7.5, muted);
  const notes = meta.note ? wrap(pdfText(meta.note), width) : [];
  const noteSpace = notes.length ? 9 + notes.length * 9 : 0;
  const sections = meta.pdfSections ?? [{ title: "", rows: meta.rows }];

  sections.forEach((section, sectionIndex) => {
    const last = sectionIndex === sections.length - 1;
    const topSpace = section.title ? 36 : 16;
    const headerHeight = topSpace + (section.rows.length ? heading.height : 0);
    const reserve = last ? noteSpace : 0;

    function beginTable() {
      y += topSpace;
      if (section.title) {
        font(10, ink, true);
        doc.text(pdfText(section.title), left, y - 10);
        font(7.5, caption);
        const count = section.rows.length;
        doc.text(`${count} ${count === 1 ? "record" : "records"}`, right, y - 10, { align: "right" });
      }
      if (section.rows.length) drawRow(heading);
    }

    function nextPage() {
      doc.addPage();
      pageHeader();
    }

    if (!section.rows.length) {
      if (y + headerHeight + 16 + reserve > bottom) nextPage();
      beginTable();
      font(8, muted);
      doc.text("No records match the current filters.", left, y + 10);
      y += 16;
      return;
    }

    section.rows.forEach((record, index) => {
      const values = columns.map(col => pdfText(record[col.key]));
      const extra = index === section.rows.length - 1 ? reserve : 0;
      const capacity = bottom - pageTop - headerHeight - extra;
      let row = measure(values);
      // Exceptionally long free-text reasons must fit on one sheet with their record.
      while (row.height > capacity && row.size > 5) {
        row = measure(values, false, row.size - 0.25);
      }
      if (row.height > capacity) throw new Error("A record is too long for one PDF page. Export to Excel for the full text.");
      const newPage = y + (index === 0 ? headerHeight : 0) + row.height + extra > bottom;
      if (newPage) nextPage();
      if (index === 0 || newPage) beginTable();
      drawRow(row);
    });
  });

  if (notes.length) {
    font(7.5, muted);
    doc.text(notes, left, y + 16);
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    rule(footer, 0.35, "#DCDCD8");
    font(7.5, slate);
    doc.text(`BMAMMS  |  ${title}`, left, footer + 15);
    doc.text(`Page ${page} of ${pages}  |  ${generated}`, right, footer + 15, { align: "right" });
  }
  doc.save(`${meta.fileBase}.pdf`);
}

export function stickerPdf(qr: string, hospital: string, code: string, equipment: string, department: string, serial: string | null) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: [100, 60] });
  doc.setDrawColor("#2C2E30").setLineWidth(0.18).rect(1, 1, 98, 58);
  doc.setTextColor("#2C2E30").setFont("helvetica", "bold").setFontSize(10);
  doc.text(hospital, 5, 8);
  doc.line(5, 11, 95, 11);
  doc.addImage(qr, "PNG", 2, 14, 42, 42, undefined, "FAST");
  function block(text: string, top: number, height: number, size: number, bold = false) {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    let lines: string[];
    do {
      doc.setFontSize(size);
      lines = doc.splitTextToSize(text.replace(/[\u2013\u2014]/g, "-"), 50);
      if (lines.length * size * 0.42 <= height) break;
      size -= 0.25;
    } while (size >= 4);
    doc.text(lines, 45, top, { baseline: "top" });
  }
  block(code, 15, 8, 14, true);
  block(equipment, 24, 12, 10, true);
  block(department, 37, 10, 9);
  if (serial) block("S/N " + serial, 48, 9, 8);
  return doc.output("blob");
}
