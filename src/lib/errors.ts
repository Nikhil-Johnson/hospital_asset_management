import { displayMessage } from "@/lib/display";

/** Turns PostgREST/Postgres failures into messages a hospital user can act on. */
export function friendlyError(error: unknown): string {
  if (error instanceof Error) return mapMessage(error.message);
  if (typeof error === "string") return mapMessage(error);
  if (error && typeof error === "object" && "message" in error) {
    return mapMessage(String((error as { message: unknown }).message));
  }
  return "Something went wrong. Please try again.";
}

function mapMessage(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes("duplicate key") || lower.includes("23505")) {
    if (lower.includes("po_number")) return "That PO number already exists. Use the number printed on the signed PO.";
    if (lower.includes("indent_no")) return "That indent number already exists. Refresh and try again.";
    if (lower.includes("permanent_asset_code")) return "That asset code is already in use. Refresh and try again.";
    if (lower.includes("ticket_no")) return "That ticket number already exists. Refresh and try again.";
    if (lower.includes("gate_pass_no")) return "That gate pass number already exists. Refresh and try again.";
    if (lower.includes("spare_code")) return "That spare code already exists. Use a unique spare code.";
    if (lower.includes("daily_utilization_logs") || lower.includes("log_date"))
      return "A utilization log already exists for this asset, date and shift.";
    if (lower.includes("email")) return "That email address is already registered.";
    return "A record with the same unique value already exists.";
  }

  if (lower.includes("row-level security") || lower.includes("42501")) {
    return "Your role is not allowed to perform this action, or the row is outside your hospital scope.";
  }

  if (lower.includes("violates foreign key")) {
    return "A referenced record no longer exists. Refresh the page and select it again.";
  }

  if (lower.includes("violates check constraint")) {
    return "One of the values is outside the allowed range for this field.";
  }

  if (lower.includes("insufficient stock")) {
    return "Insufficient stock for this issue.";
  }

  if (lower.includes("failed to fetch") || lower.includes("networkerror")) {
    return "Cannot reach Supabase. Check your connection and try again.";
  }

  return displayMessage(message);
}
