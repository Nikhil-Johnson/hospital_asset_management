import { formatCount } from "@/lib/display";
import { validateText } from "@/lib/validation";
import { limits } from "@/lib/numbers";
import { RISK_LABELS } from "@/lib/display";
import { useState, type FormEvent } from "react";
import * as XLSX from "xlsx";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { friendlyError } from "@/lib/errors";
import { formatCurrency } from "@/lib/format";
import type { BulkAssetInput } from "@/hooks/useAssetsData";
import type {
  BuildingLocationRow,
  DepartmentRow,
  MasterCatalogRow,
  RiskLevel,
  VendorRow,
} from "@/types/bmamms";

const TEMPLATE_HEADERS = [
  "Catalog",
  "Department Code",
  "Serial Number",
  "Risk Level",
  "Installation Date",
  "Purchase Cost",
  "Vendor",
  "Location",
];

const RISK_VALUES: RiskLevel[] = ["HIGH", "MEDIUM", "LOW"];

type ParsedRow = {
  rowNumber: number;
  input: BulkAssetInput;
  label: string;
  departmentCode: string;
};

type RowError = {
  rowNumber: number;
  messages: string[];
};

export function BulkImportModal({
  catalogs,
  departments,
  vendors,
  locations,
  onClose,
  onImport,
}: {
  catalogs: MasterCatalogRow[];
  departments: DepartmentRow[];
  vendors: VendorRow[];
  locations: BuildingLocationRow[];
  onClose: () => void;
  onImport: (rows: BulkAssetInput[]) => Promise<void>;
}) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [validRows, setValidRows] = useState<ParsedRow[]>([]);
  const [errors, setErrors] = useState<RowError[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function downloadTemplate() {
    const example = [
      {
        Catalog: catalogs[0]?.equipment_name ?? "GE Voluson S8 Ultrasound",
        "Department Code": departments[0]?.dept_code ?? "CAR",
        "Serial Number": "LEGACY-ULS-001",
        "Risk Level": "MEDIUM",
        "Installation Date": "2024-04-15",
        "Purchase Cost": 1250000,
        Vendor: vendors[0]?.vendor_name ?? "GE HealthCare",
        Location: locations[0] ? locationLabel(locations[0]) : "",
      },
      {
        Catalog: catalogs[1]?.equipment_name ?? "ICU Fowler Bed",
        "Department Code": departments[1]?.dept_code ?? "NEU",
        "Serial Number": "LEGACY-BED-014",
        "Risk Level": "LOW",
        "Installation Date": "2023-11-02",
        "Purchase Cost": 48000,
        Vendor: "",
        Location: "",
      },
    ];

    const sheet = XLSX.utils.json_to_sheet(example, { header: TEMPLATE_HEADERS });
    sheet["!cols"] = [
      { wch: 34 },
      { wch: 18 },
      { wch: 20 },
      { wch: 12 },
      { wch: 18 },
      { wch: 16 },
      { wch: 26 },
      { wch: 30 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "Assets");
    XLSX.writeFile(workbook, "bmamms-legacy-asset-template.xlsx");
  }

  async function handleFile(file: File) {
    setParseError(null);
    setValidRows([]);
    setErrors([]);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array", raw: true });
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) throw new Error("The workbook has no sheets.");
      const sheet = workbook.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "", raw: true });

      if (rawRows.length === 0) throw new Error("The first sheet has no data rows.");

      const seenSerials = new Set<string>();
      const parsed: ParsedRow[] = [];
      const rowErrors: RowError[] = [];

      rawRows.forEach((rawRow, index) => {
        const rowNumber = index + 2;
        const row = normalizeRow(rawRow);
        const messages: string[] = [];

        const catalogQuery = asText(row.catalog);
        if (!catalogQuery) {
          messages.push("Catalog is required (name, model or catalog UUID).");
        }

        const departmentCode = asText(row.departmentcode).toUpperCase();
        if (!departmentCode) {
          messages.push("Department Code is required (e.g. CAR).");
        }

        const risk = asText(row.risklevel).toUpperCase();
        const riskLevel = RISK_VALUES.includes(risk as RiskLevel) ? (risk as RiskLevel) : null;
        if (!risk) {
          messages.push("Risk Level is required (High, Medium or Low).");
        } else if (!riskLevel) {
          messages.push(`Risk Level "${risk}" is invalid. Use High, Medium or Low.`);
        }

        const serial = asText(row.serialnumber) || null;
        if (serial) {
          const error = validateText(serial, "identifier");
          if (error) messages.push("Serial number: " + error);
          const key = serial.toLowerCase();
          if (seenSerials.has(key)) messages.push(`Serial number "${serial}" appears more than once in this file.`);
          seenSerials.add(key);
        }

        const installationDate = parseDate(row.installationdate);
        if (!installationDate) {
          messages.push("Installation Date must be a valid date (YYYY-MM-DD or DD/MM/YYYY).");
        }

        const cost = parseMoney(row.purchasecost);
        if (asText(row.purchasecost) && cost === null) {
          messages.push("Purchase Cost must be between ₹0 and ₹50,00,00,000 with at most two decimals.");
        }

        const catalogMatches = matchCatalog(catalogQuery, catalogs);
        if (catalogQuery && catalogMatches.length === 0) {
          messages.push(`Catalog "${catalogQuery}" was not found.`);
        } else if (catalogMatches.length > 1) {
          messages.push(`Catalog "${catalogQuery}" matches ${formatCount(catalogMatches.length, "model")}. Use the catalog name or UUID.`);
        }

        const department = departments.find((entry) => entry.dept_code.toUpperCase() === departmentCode);
        if (departmentCode && !department) {
          messages.push(`Department code "${departmentCode}" was not found.`);
        }

        let vendorId: string | null = null;
        const vendorQuery = asText(row.vendor);
        if (vendorQuery) {
          const vendor = vendors.find((entry) => entry.vendor_name.toLowerCase() === vendorQuery.toLowerCase());
          if (!vendor) messages.push(`Vendor "${vendorQuery}" was not found.`);
          else vendorId = vendor.vendor_id;
        }

        let locationId: string | null = null;
        const locationQuery = asText(row.location);
        if (locationQuery) {
          const matches = locations.filter(
            (entry) =>
              locationLabel(entry).toLowerCase() === locationQuery.toLowerCase() ||
              entry.building_name.toLowerCase() === locationQuery.toLowerCase() ||
              (entry.room_ward_name ?? "").toLowerCase() === locationQuery.toLowerCase(),
          );
          if (matches.length === 0) messages.push(`Location "${locationQuery}" was not found.`);
          else locationId = matches[0].location_id;
        }

        if (messages.length > 0 || !catalogMatches[0] || !department || !riskLevel || !installationDate) {
          rowErrors.push({ rowNumber, messages: messages.length > 0 ? messages : ["Row could not be parsed."] });
          return;
        }

        const catalog = catalogMatches[0];
        parsed.push({
          rowNumber,
          departmentCode: department.dept_code,
          label: catalog.equipment_name,
          input: {
            catalog_id: catalog.catalog_id,
            department_id: department.department_id,
            vendor_id: vendorId,
            location_id: locationId,
            serial_number: serial,
            purchase_cost: cost,
            installation_date: installationDate,
            risk_level: riskLevel,
          },
        });
      });

      setValidRows(parsed);
      setErrors(rowErrors);
    } catch (cause) {
      setParseError(friendlyError(cause));
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (validRows.length === 0) {
      setParseError("There are no valid rows to import. Fix the error rows and upload again.");
      return;
    }
    setSaving(true);
    setParseError(null);
    try {
      await onImport(validRows.map((row) => row.input));
    } catch (cause) {
      setParseError(friendlyError(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Bulk import legacy assets"
      description="Upload the .xlsx/.csv template. Valid rows are previewed before anything is inserted."
      size="3xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="bulk-import-form"
            loading={saving}
            disabled={validRows.length === 0}
            icon={<Upload className="size-4" aria-hidden="true" />}
          >
            Import {validRows.length > 0 ? `${formatCount(validRows.length, "valid asset")}` : "valid assets"}
          </Button>
        </>
      }
    >
      <form id="bulk-import-form" onSubmit={handleSubmit} className="space-y-4">
        {parseError ? <Banner tone="danger">{parseError}</Banner> : null}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <div>
            <p className="text-sm font-semibold text-slate-800">1. Download the template</p>
            <p className="text-xs text-slate-500">
              Columns: Catalog, Department Code, Serial Number, Risk Level, Installation Date, Purchase Cost, Vendor,
              Location.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={<Download className="size-3.5" aria-hidden="true" />}
            onClick={downloadTemplate}
          >
            Download .xlsx template
          </Button>
        </div>

        <div className="rounded-xl border border-slate-200 p-4">
          <p className="mb-2 text-sm font-semibold text-slate-800">2. Upload filled workbook</p>
          <input
            type="file"
            accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleFile(file);
            }}
            className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-clinical-50 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-clinical-700"
          />
          {fileName ? (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-500">
              <FileSpreadsheet className="size-3.5" aria-hidden="true" />
              {fileName}
            </p>
          ) : null}
          <p className="mt-2 text-[11px] text-slate-500">
            The parser matches catalog by name, model or UUID, and department by department code. Vendor and
            location are optional but must match an existing master record.
          </p>
        </div>

        {validRows.length === 0 && errors.length === 0 ? (
          <EmptyState
            icon={Upload}
            title="No file parsed yet"
            description="Download the template, fill it, then choose the file to see a valid/error preview."
          />
        ) : null}

        {validRows.length > 0 || errors.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Valid rows</p>
                <Badge tone="success">{validRows.length}</Badge>
              </div>
              <p className="mt-1 text-[11px] text-emerald-700">
                These rows will be inserted with generated permanent codes and PM frequencies.
              </p>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-rose-800">Error rows</p>
                <Badge tone={errors.length > 0 ? "danger" : "neutral"}>{errors.length}</Badge>
              </div>
              <p className="mt-1 text-[11px] text-rose-700">
                Error rows are skipped. Valid rows can still be imported.
              </p>
            </div>
          </div>
        ) : null}

        {validRows.length > 0 ? (
          <div className="max-h-56 overflow-auto rounded-lg border border-slate-100">
            <table className="min-w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-2 py-2">Row</th>
                  <th className="px-2 py-2">Catalogue</th>
                  <th className="px-2 py-2">Dept</th>
                  <th className="px-2 py-2">Serial</th>
                  <th className="px-2 py-2">Risk</th>
                  <th className="px-2 py-2">Installed</th>
                  <th className="px-2 py-2 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {validRows.map((row) => (
                  <tr key={row.rowNumber}>
                    <td className="px-2 py-1.5 text-slate-500">{row.rowNumber}</td>
                    <td className="px-2 py-1.5 font-medium text-slate-700">{row.label}</td>
                    <td className="px-2 py-1.5 text-slate-600">{row.departmentCode}</td>
                    <td className="px-2 py-1.5 font-mono text-[10px] text-slate-600">{row.input.serial_number ?? "Not set"}</td>
                    <td className="px-2 py-1.5 text-slate-600">{RISK_LABELS[row.input.risk_level]}</td>
                    <td className="px-2 py-1.5 text-slate-600">{row.input.installation_date}</td>
                    <td className="px-2 py-1.5 text-right text-slate-700">{formatCurrency(row.input.purchase_cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {errors.length > 0 ? (
          <div className="max-h-56 overflow-auto rounded-lg border border-rose-100 bg-rose-50/40">
            <table className="min-w-full text-xs">
              <thead className="sticky top-0 bg-rose-50 text-left text-[10px] font-semibold uppercase tracking-wide text-rose-700">
                <tr>
                  <th className="px-2 py-2">Row</th>
                  <th className="px-2 py-2">Problems</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rose-100/70">
                {errors.map((row) => (
                  <tr key={row.rowNumber}>
                    <td className="px-2 py-1.5 align-top text-rose-700">{row.rowNumber}</td>
                    <td className="px-2 py-1.5 text-rose-700">
                      <ul className="list-inside list-disc space-y-0.5">
                        {row.messages.map((message) => (
                          <li key={message}>{message}</li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}

function normalizeRow(row: Record<string, unknown>): Record<string, unknown> {
  const normalized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    normalized[key.toLowerCase().replace(/[^a-z0-9]/g, "")] = value;
  }
  return normalized;
}

function asText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function matchCatalog(query: string, catalogs: MasterCatalogRow[]): MasterCatalogRow[] {
  const term = query.trim().toLowerCase();
  if (!term) return [];
  const byId = catalogs.filter((catalog) => catalog.catalog_id.toLowerCase() === term);
  if (byId.length > 0) return byId;
  const byName = catalogs.filter((catalog) => catalog.equipment_name.toLowerCase() === term);
  if (byName.length > 0) return byName;
  return catalogs.filter(
    (catalog) =>
      catalog.equipment_name.toLowerCase().includes(term) ||
      (catalog.model_no ?? "").toLowerCase() === term,
  );
}

function locationLabel(location: BuildingLocationRow): string {
  return [location.building_name, location.floor, location.room_ward_name].filter(Boolean).join(" · ");
}

function parseMoney(value: unknown): number | null {
  const text = asText(value).replace(/^(?:₹|INR)\s*/i, "");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(text)) return null;
  const cost = Number(text.replaceAll(",", ""));
  return Number.isFinite(cost) && cost <= limits.purchase.max ? cost : null;
}

function parseDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;

  if (typeof value === "number" && Number.isFinite(value)) {
    const epoch = Date.UTC(1899, 11, 30);
    const date = new Date(epoch + value * 86_400_000);
    return Number.isNaN(date.getTime()) ? null : toIso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  }

  const raw = String(value).trim();
  if (!raw) return null;

  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw);
  if (isoMatch) return toIso(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));

  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(raw);
  if (dmyMatch) {
    const year = Number(dmyMatch[3]) < 100 ? 2000 + Number(dmyMatch[3]) : Number(dmyMatch[3]);
    return toIso(year, Number(dmyMatch[2]), Number(dmyMatch[1]));
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return toIso(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
}

function toIso(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
