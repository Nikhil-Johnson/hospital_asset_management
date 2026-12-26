import type { Json } from "@/types/bmamms";

export type JsonRecord = Record<string, Json | undefined>;

export type DiffField = {
  key: string;
  before: Json | undefined;
  after: Json | undefined;
  changed: boolean;
};

/** Normalises audit_logs.old_values / new_values (polymorphic JSONB) into a flat record. */
export function asJsonRecord(value: Json | null | undefined): JsonRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as JsonRecord;
}

function stable(value: Json | undefined): string {
  if (value === undefined) return "__undefined__";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** Union of keys from both snapshots, with a changed flag per field. */
export function diffJson(oldValues: Json | null, newValues: Json | null): DiffField[] {
  const before = asJsonRecord(oldValues);
  const after = asJsonRecord(newValues);
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)])).sort();
  return keys.map((key) => ({
    key,
    before: before[key],
    after: after[key],
    changed: stable(before[key]) !== stable(after[key]),
  }));
}

export function changedFieldCount(oldValues: Json | null, newValues: Json | null): number {
  return diffJson(oldValues, newValues).filter((field) => field.changed).length;
}

export function formatJsonValue(value: Json | undefined, max = 180): string {
  if (value === undefined) return "Not set";
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return value.length > max ? `${value.slice(0, max)}…` : value;
  let text: string;
  try {
    text = JSON.stringify(value);
  } catch {
    text = String(value);
  }
  return text.length > max ? `${text.slice(0, max)}…` : text;
}
