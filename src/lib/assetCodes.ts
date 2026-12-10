import { supabase } from "@/lib/supabase";

const CODE_PATTERN = /^([A-Z]+)(\d+)$/;
const BASELINE_SEQUENCE = 2_8800;

/** Extracts the numeric suffix from a permanent asset code, e.g. CAR0028801 → 28801. */
export function parseAssetSequence(code: string, prefix: string): number | null {
  const match = CODE_PATTERN.exec(code.toUpperCase());
  if (!match) return null;
  if (match[1] !== prefix.toUpperCase()) return null;
  const numeric = Number.parseInt(match[2], 10);
  return Number.isFinite(numeric) ? numeric : null;
}

export function formatAssetCode(prefix: string, sequence: number): string {
  return `${prefix.toUpperCase()}${String(sequence).padStart(7, "0")}`;
}

/**
 * Builds the next immutable code for a department, e.g. CAR0028802. Reads the
 * hospital's existing codes for the prefix and increments the highest suffix.
 */
export async function nextPermanentAssetCode(hospitalId: string, deptCode: string): Promise<string> {
  const prefix = deptCode.trim().toUpperCase();
  if (!prefix) throw new Error("A department code is required to generate the asset code.");

  const { data, error } = await supabase
    .from("assets")
    .select("permanent_asset_code")
    .eq("hospital_id", hospitalId)
    .like("permanent_asset_code", `${prefix}%`);

  if (error) throw new Error(`Could not generate an asset code: ${error.message}`);

  let highest = BASELINE_SEQUENCE - 1;
  for (const row of data ?? []) {
    const sequence = parseAssetSequence(row.permanent_asset_code, prefix);
    if (sequence !== null && sequence > highest) highest = sequence;
  }
  return formatAssetCode(prefix, highest + 1);
}

export type QrMetadata = {
  code: string;
  hospital: string;
  equipment: string;
  department: string;
  serial?: string | null;
};

/** QR payload stored in assets.qr_code_payload and printed on the sticker. */
export function buildQrPayload(meta: QrMetadata): string {
  return JSON.stringify({
    v: 1,
    code: meta.code,
    hospital: meta.hospital,
    equipment: meta.equipment,
    department: meta.department,
    serial: meta.serial ?? null,
  });
}

/** Human-readable fallback when qr_code_payload is null on legacy rows. */
export function qrValueForAsset(code: string, payload: string | null): string {
  return payload && payload.trim().length > 0 ? payload : code;
}

/** IND-2026-0042 using the current year and the highest existing suffix. */
export async function nextIndentNumber(hospitalId: string): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `IND-${year}-`;
  const { data, error } = await supabase
    .from("equipment_indents")
    .select("indent_no")
    .eq("hospital_id", hospitalId)
    .like("indent_no", `${prefix}%`)
    .order("indent_no", { ascending: false })
    .limit(1);

  if (error) throw new Error(`Could not generate an indent number: ${error.message}`);

  const latest = data?.[0]?.indent_no;
  const match = latest ? /(\d+)$/.exec(latest) : null;
  const next = match ? Number.parseInt(match[1], 10) + 1 : 1;
  return `${prefix}${String(next).padStart(4, "0")}`;
}
