import { supabase } from "@/lib/supabase";

/**
 * Sequential document numbers for Stage 4. Format: `<PREFIX>-<YEAR>-<4 digits>`
 * (BT-2026-0003 / GP-2026-0001). Callers retry once on a unique violation; the
 * database remains the source of truth for uniqueness.
 */
async function nextSequence(
  table: "breakdown_tickets" | "gate_passes",
  prefix: string,
  hospitalId: string,
): Promise<string> {
  const year = new Date().getFullYear();
  const token = `${prefix}-${year}-`;

  if (table === "breakdown_tickets") {
    const { data, error } = await supabase
      .from("breakdown_tickets")
      .select("ticket_no")
      .eq("hospital_id", hospitalId)
      .like("ticket_no", `${token}%`)
      .order("ticket_no", { ascending: false })
      .limit(1);
    if (error) throw new Error(`Could not generate a ticket number: ${error.message}`);
    const latest = data?.[0]?.ticket_no;
    const match = latest ? /(\d+)$/.exec(latest) : null;
    const next = match ? Number.parseInt(match[1]!, 10) + 1 : 1;
    return `${token}${String(next).padStart(4, "0")}`;
  }

  const { data, error } = await supabase
    .from("gate_passes")
    .select("gate_pass_no")
    .eq("hospital_id", hospitalId)
    .like("gate_pass_no", `${token}%`)
    .order("gate_pass_no", { ascending: false })
    .limit(1);
  if (error) throw new Error(`Could not generate a gate pass number: ${error.message}`);
  const latest = data?.[0]?.gate_pass_no;
  const match = latest ? /(\d+)$/.exec(latest) : null;
  const next = match ? Number.parseInt(match[1]!, 10) + 1 : 1;
  return `${token}${String(next).padStart(4, "0")}`;
}

export async function nextTicketNumber(hospitalId: string): Promise<string> {
  return nextSequence("breakdown_tickets", "BT", hospitalId);
}

export async function nextGatePassNumber(hospitalId: string): Promise<string> {
  return nextSequence("gate_passes", "GP", hospitalId);
}
