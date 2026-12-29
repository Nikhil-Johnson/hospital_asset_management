import { allPages } from "@/lib/paging";
import { HOSPITAL_CODE } from "@/lib/constants";
import { supabase } from "@/lib/supabase";

export function assetPrefix(hospitalCode: string, department: string) {
  const code = hospitalCode.trim().toUpperCase();
  const dept = department.trim().toUpperCase();
  if (!code || !dept) throw new Error("Select a hospital and department.");
  return code === HOSPITAL_CODE ? dept : code.replace(/[^A-Z0-9]/g, "") + "-" + dept;
}

export const initialSequence = (code: string) => code === HOSPITAL_CODE ? 28800 : 1;

/** Page through one hospital only, even when an import spans many departments. */
export function hospitalAssetCodes(hospitalId: string, prefix = "") {
  return allPages((start, end) => {
    let query = supabase.from("assets").select("permanent_asset_code").eq("hospital_id", hospitalId);
    if (prefix) query = query.like("permanent_asset_code", prefix + "%");
    return query.order("permanent_asset_code").range(start, end);
  });
}

/** Extracts the numeric suffix from a permanent asset code, e.g. CAR0028801 → 28801. */
export function parseAssetSequence(code: string, prefix: string): number | null {
  if (!prefix || !code.toUpperCase().startsWith(prefix.toUpperCase())) return null;
  const suffix = code.slice(prefix.length);
  if (!/^\d+$/.test(suffix)) return null;
  const numeric = Number.parseInt(suffix, 10);
  return Number.isFinite(numeric) ? numeric : null;
}

export function formatAssetCode(prefix: string, sequence: number): string {
  return `${prefix.toUpperCase()}${String(sequence).padStart(7, "0")}`;
}

/**
 * Builds the next immutable code for a department, e.g. CAR0028802. Reads the
 * hospital's existing codes for the prefix and increments the highest suffix.
 */
export async function nextPermanentAssetCode(hospitalId: string, hospitalCode: string, deptCode: string): Promise<string> {
  const prefix = assetPrefix(hospitalCode, deptCode);

  const data = await hospitalAssetCodes(hospitalId, prefix);

  let highest = initialSequence(hospitalCode) - 1;
  for (const row of data ?? []) {
    const sequence = parseAssetSequence(row.permanent_asset_code, prefix);
    if (sequence !== null && sequence > highest) highest = sequence;
  }
  return formatAssetCode(prefix, highest + 1);
}

// Use the same stable payload for legacy stickers, registration and import.
export function buildQrPayload(hospitalCode: string, code: string): string {
  return ["BMAMMS", hospitalCode, code].join("|");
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
