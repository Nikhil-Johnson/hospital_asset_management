import { supabase } from "@/lib/supabase";
import { nextTicketNumber } from "@/lib/docNumbers";
import type {
  AssetRow,
  BreakdownTicketRow,
  OperationalStatus,
  TicketPriority,
} from "@/types/bmamms";

export type CreateBreakdownTicketInput = {
  hospitalId: string;
  asset: Pick<AssetRow, "asset_id" | "current_department_id">;
  reportedBy: string;
  priority: TicketPriority;
  faultDescription: string;
  /** Asset status applied after the ticket is created. Pass null to skip. */
  assetStatus?: OperationalStatus | null;
};

/**
 * Shared breakdown-ticket creation used by the service-call modal and by the PM
 * "fault detected" escalation. Inserts an OPEN ticket, then moves the asset to
 * UNDER_MAINTENANCE (default) so the register reflects the downtime.
 */
export async function createBreakdownTicket(
  input: CreateBreakdownTicketInput,
): Promise<BreakdownTicketRow> {
  const description = input.faultDescription.trim();
  if (description.length < 5) {
    throw new Error("Describe the fault in at least 5 characters.");
  }

  let lastError: Error | null = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const ticketNo = await nextTicketNumber(input.hospitalId);
    const { data, error } = await supabase
      .from("breakdown_tickets")
      .insert({
        hospital_id: input.hospitalId,
        ticket_no: ticketNo,
        asset_id: input.asset.asset_id,
        department_id: input.asset.current_department_id,
        reported_by: input.reportedBy,
        priority: input.priority,
        fault_description: description,
        status: "OPEN",
        reported_at: new Date().toISOString(),
      })
      .select("*")
      .single();

    if (!error && data) {
      if (input.assetStatus !== null) {
        const assetStatus = input.assetStatus ?? "UNDER_MAINTENANCE";
        await supabase
          .from("assets")
          .update({ operational_status: assetStatus })
          .eq("hospital_id", input.hospitalId)
          .eq("asset_id", input.asset.asset_id);
      }
      return data;
    }

    lastError = new Error(error?.message ?? "Could not create the service call.");
    if (error?.code !== "23505") break;
  }

  throw lastError ?? new Error("Could not create the service call.");
}
