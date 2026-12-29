import { assertNumber, limits } from "@/lib/numbers";
import { DEPARTMENT_SCOPED_ROLES } from "@/lib/constants";
import { friendlyError } from "@/lib/errors";
import { useCallback, useRef, useState } from "react";
import { useInitialLoad } from "./useInitialLoad";
import { supabase, workspaceId } from "@/lib/supabase";
import { nextGatePassNumber } from "@/lib/docNumbers";
import { createBreakdownTicket } from "@/lib/tickets";
import type {
  AssetRow,
  BreakdownTicketRow,
  DepartmentRow,
  GatePassPurpose,
  GatePassRow,
  MasterCatalogRow,
  SpareRow,
  SpareTransactionRow,
  TicketPriority,
  TicketStatus,
  UserRow,
  VendorRow,
} from "@/types/bmamms";

export type TicketWithRefs = BreakdownTicketRow & {
  asset: AssetRow | null;
  catalog: MasterCatalogRow | null;
  department: DepartmentRow | null;
  assignee: UserRow | null;
  reporter: UserRow | null;
  outward_gate_passes: number;
};

export type GatePassWithRefs = GatePassRow & {
  asset: AssetRow | null;
  vendor: VendorRow | null;
  issuer: UserRow | null;
};

export type SpareTxnWithRefs = SpareTransactionRow & {
  spare: SpareRow | null;
  actor: UserRow | null;
};

export type CreateTicketInput = {
  assetId: string;
  priority: TicketPriority;
  faultDescription: string;
};

export type CreateGatePassInput = {
  ticket: TicketWithRefs;
  vendorId: string;
  purpose: GatePassPurpose;
  outwardDate: string;
  expectedReturnDate: string | null;
};

const RESOLVED_STATUSES: TicketStatus[] = ["RESOLVED", "CLOSED"];

/** Breakdown calls, gate passes and ticket-linked spare issues. */
export function useTicketsData(hospitalId: string | null, appUser: UserRow | null) {
  const [tickets, setTickets] = useState<TicketWithRefs[]>([]);
  const [gatePasses, setGatePasses] = useState<GatePassWithRefs[]>([]);
  const [spares, setSpares] = useState<SpareRow[]>([]);
  const [spareTransactions, setSpareTransactions] = useState<SpareTxnWithRefs[]>([]);
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [catalogs, setCatalogs] = useState<MasterCatalogRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const { user_id: viewerId, role: viewerRole, department_id: viewerDepartment } = appUser ?? {};

  const load = useCallback(async () => {
    if (!hospitalId || !viewerId || !viewerRole) {
      setTickets([]);
      setGatePasses([]);
      setSpares([]);
      setSpareTransactions([]);
      setAssets([]);
      setCatalogs([]);
      return;
    }

    const requestId = ++requestRef.current;
    setError(null);

    try {
      const [
        ticketResult,
        gatePassResult,
        assetResult,
        catalogResult,
        departmentResult,
        userResult,
        vendorResult,
        spareResult,
        spareTxnResult,
      ] = await Promise.all([
        supabase
          .from("breakdown_tickets")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("reported_at", { ascending: false }),
        supabase
          .from("gate_passes")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("outward_date", { ascending: false }),
        supabase.from("assets").select("*").eq("hospital_id", hospitalId).eq("is_deleted", false),
        supabase
          .from("master_equipment_catalog")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false),
        supabase
          .from("departments")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false),
        supabase.from("users").select("*").eq("hospital_id", hospitalId).eq("is_deleted", false),
        supabase
          .from("vendors_agencies")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("vendor_name", { ascending: true }),
        supabase
          .from("spares_inventory")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("spare_name", { ascending: true }),
        supabase
          .from("spare_transactions")
          .select("*")
          .eq("hospital_id", hospitalId)
          .order("transacted_at", { ascending: false }),
      ]);

      for (const result of [
        ticketResult,
        gatePassResult,
        assetResult,
        catalogResult,
        departmentResult,
        userResult,
        vendorResult,
        spareResult,
        spareTxnResult,
      ]) {
        if (result.error) throw new Error(result.error.message);
      }

      if (requestId !== requestRef.current) return;

      const deptScoped = DEPARTMENT_SCOPED_ROLES.includes(viewerRole);
      const assetRows = assetResult.data ?? [];
      const departmentRows = departmentResult.data ?? [];
      const userRows = userResult.data ?? [];
      const vendorRows = vendorResult.data ?? [];
      const spareRows = spareResult.data ?? [];
      const gatePassRows = gatePassResult.data ?? [];

      const assetMap = new Map(assetRows.map((row) => [row.asset_id, row]));
      const catalogMap = new Map((catalogResult.data ?? []).map((row) => [row.catalog_id, row]));
      const departmentMap = new Map(departmentRows.map((row) => [row.department_id, row]));
      const userMap = new Map(userRows.map((row) => [row.user_id, row]));
      const vendorMap = new Map(vendorRows.map((row) => [row.vendor_id, row]));
      const spareMap = new Map(spareRows.map((row) => [row.spare_id, row]));

      const outwardCount = new Map<string, number>();
      for (const pass of gatePassRows) {
        if (pass.status !== "OUTWARD" || !pass.ticket_id) continue;
        outwardCount.set(pass.ticket_id, (outwardCount.get(pass.ticket_id) ?? 0) + 1);
      }

      const enrichedTickets = (ticketResult.data ?? [])
        .map((ticket) => {
          const asset = assetMap.get(ticket.asset_id) ?? null;
          return {
            ...ticket,
            asset,
            catalog: asset ? (catalogMap.get(asset.catalog_id) ?? null) : null,
            department: departmentMap.get(ticket.department_id) ?? null,
            assignee: ticket.assigned_to ? (userMap.get(ticket.assigned_to) ?? null) : null,
            reporter: userMap.get(ticket.reported_by) ?? null,
            outward_gate_passes: outwardCount.get(ticket.ticket_id) ?? 0,
          };
        })
        .filter((ticket) => {
          if (deptScoped) {
            return ticket.department_id === viewerDepartment;
          }
          return true;
        });

      const visibleTicketIds = new Set(enrichedTickets.map((ticket) => ticket.ticket_id));

      const enrichedGatePasses = gatePassRows
        .filter((pass) => {
          if (deptScoped) {
            if (pass.ticket_id) return visibleTicketIds.has(pass.ticket_id);
            const asset = assetMap.get(pass.asset_id);
            return asset?.current_department_id === viewerDepartment;
          }
          return true;
        })
        .map((pass) => ({
          ...pass,
          asset: assetMap.get(pass.asset_id) ?? null,
          vendor: vendorMap.get(pass.vendor_id) ?? null,
          issuer: userMap.get(pass.issued_by) ?? null,
        }));

      setTickets(enrichedTickets);
      setGatePasses(enrichedGatePasses);
      setSpares(spareRows);
      setSpareTransactions(
        (spareTxnResult.data ?? []).map((txn) => ({
          ...txn,
          spare: spareMap.get(txn.spare_id) ?? null,
          actor: userMap.get(txn.transacted_by) ?? null,
        })),
      );
      setAssets(deptScoped ? assetRows.filter(asset => asset.current_department_id === viewerDepartment) : assetRows);
      setCatalogs(catalogResult.data ?? []);
      setDepartments(departmentRows);
      setVendors(vendorRows);
      setUsers(userRows);
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof Error ? friendlyError(cause) : "Could not load service calls.");
      return false;
    }
  }, [hospitalId, viewerId, viewerRole, viewerDepartment]);

  const loading = useInitialLoad(load);

  const createTicket = useCallback(
    async (input: CreateTicketInput) => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");
      const asset = assets.find((row) => row.asset_id === input.assetId);
      if (!asset) throw new Error("Select the asset this service call is for.");

      const ticket = await createBreakdownTicket({
        hospitalId,
        asset,
        reportedBy: appUser.user_id,
        priority: input.priority,
        faultDescription: input.faultDescription,
      });
      await load();
      return ticket;
    },
    [appUser, assets, hospitalId, load],
  );

  const assignTicket = useCallback(
    async (ticket: Pick<BreakdownTicketRow, "ticket_id">, userId: string, status: "ASSIGNED" | "IN_PROGRESS") => {
      const { error: updateError } = await supabase
        .from("breakdown_tickets")
        .update({ assigned_to: userId, status })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("ticket_id", ticket.ticket_id);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, load],
  );

  const addVendorNote = useCallback(
    async (ticket: BreakdownTicketRow, note: string) => {
      const text = note.trim();
      if (text.length < 2) throw new Error("Enter a vendor note with at least 2 characters.");
      const line = `[${new Date().toISOString()}] ${text}`;
      const combined = ticket.vendor_communication_notes
        ? `${ticket.vendor_communication_notes}\n${line}`
        : line;

      const { error: updateError } = await supabase
        .from("breakdown_tickets")
        .update({ vendor_communication_notes: combined })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("ticket_id", ticket.ticket_id);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, load],
  );

  const resolveTicket = useCallback(
    async (ticket: BreakdownTicketRow, resolutionNotes: string, downtimeHours: number) => {
      const notes = resolutionNotes.trim();
      if (notes.length < 5) throw new Error("Enter resolution notes with at least 5 characters.");
      assertNumber(downtimeHours, limits.downtime);

      const { error: updateError } = await supabase
        .from("breakdown_tickets")
        .update({
          status: "RESOLVED",
          resolution_notes: notes,
          downtime_hours: downtimeHours,
          resolved_at: new Date().toISOString(),
        })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("ticket_id", ticket.ticket_id);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, load],
  );

  const closeTicket = useCallback(
    async (ticket: BreakdownTicketRow) => {
      if (!appUser) throw new Error("No signed-in user context is available.");

      const { data: openPasses, error: passError } = await supabase
        .from("gate_passes")
        .select("gate_pass_id")
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("ticket_id", ticket.ticket_id)
        .eq("status", "OUTWARD")
        .eq("is_deleted", false)
        .limit(1);
      if (passError) throw new Error(passError.message);
      if ((openPasses ?? []).length > 0) {
        throw new Error(
          "This call still has an open outward gate pass. Mark the asset as returned before closing.",
        );
      }

      const { error: updateError } = await supabase
        .from("breakdown_tickets")
        .update({
          status: "CLOSED",
          closed_by: appUser.user_id,
          closed_at: new Date().toISOString(),
        })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("ticket_id", ticket.ticket_id);
      if (updateError) throw new Error(updateError.message);

      await supabase
        .from("assets")
        .update({ operational_status: "ACTIVE" })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("asset_id", ticket.asset_id);
      await load();
    },
    [hospitalId, appUser, load],
  );

  const issueSpare = useCallback(
    async (ticket: BreakdownTicketRow, spareId: string, quantity: number, remarks: string | null) => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");
      assertNumber(quantity, limits.stock);

      const { error: insertError } = await supabase.from("spare_transactions").insert({
        hospital_id: hospitalId,
        spare_id: spareId,
        ticket_id: ticket.ticket_id,
        txn_type: "ISSUED_TO_TICKET",
        quantity,
        transacted_by: appUser.user_id,
        remarks: remarks?.trim() || null,
      });
      if (insertError) throw new Error(insertError.message);
      await load();
    },
    [appUser, hospitalId, load],
  );

  const createGatePass = useCallback(
    async (input: CreateGatePassInput) => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");
      if (!input.vendorId) throw new Error("Select the vendor or calibration lab receiving the asset.");
      if (!input.ticket.asset) throw new Error("This call has no linked asset.");

      let lastError: Error | null = null;

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const gatePassNo = await nextGatePassNumber(hospitalId);
        const { data, error: insertError } = await supabase
          .from("gate_passes")
          .insert({
            hospital_id: hospitalId,
            gate_pass_no: gatePassNo,
            asset_id: input.ticket.asset_id,
            ticket_id: input.ticket.ticket_id,
            vendor_id: input.vendorId,
            purpose: input.purpose,
            outward_date: new Date(`${input.outwardDate}T00:00:00`).toISOString(),
            expected_return_date: input.expectedReturnDate
              ? new Date(`${input.expectedReturnDate}T00:00:00`).toISOString()
              : null,
            issued_by: appUser.user_id,
            status: "OUTWARD",
          })
          .select("*")
          .single();

        if (!insertError && data) {
          await supabase
            .from("assets")
            .update({ operational_status: "EXTERNAL_SERVICE" })
            .eq("hospital_id", workspaceId(hospitalId))
            .eq("asset_id", input.ticket.asset_id);

          if (!RESOLVED_STATUSES.includes(input.ticket.status)) {
            await supabase
              .from("breakdown_tickets")
              .update({ status: "EXTERNAL_SERVICE" })
              .eq("hospital_id", workspaceId(hospitalId))
              .eq("ticket_id", input.ticket.ticket_id);
          }

          await load();
          return data;
        }

        lastError = new Error(insertError?.message ?? "Could not create the gate pass.");
        if (insertError?.code !== "23505") break;
      }

      throw lastError ?? new Error("Could not create the gate pass.");
    },
    [appUser, hospitalId, load],
  );

  const returnGatePass = useCallback(
    async (gatePass: GatePassRow) => {
      const { error: updateError } = await supabase
        .from("gate_passes")
        .update({ status: "RETURNED", inward_date: new Date().toISOString() })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("gate_pass_id", gatePass.gate_pass_id);
      if (updateError) throw new Error(updateError.message);

      const linkedTicket = gatePass.ticket_id
        ? tickets.find((row) => row.ticket_id === gatePass.ticket_id) ?? null
        : null;
      const assetStatus =
        linkedTicket && RESOLVED_STATUSES.includes(linkedTicket.status) ? "ACTIVE" : "UNDER_MAINTENANCE";

      await supabase
        .from("assets")
        .update({ operational_status: assetStatus })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("asset_id", gatePass.asset_id);
      await load();
    },
    [hospitalId, load, tickets],
  );

  return {
    tickets,
    gatePasses,
    spares,
    spareTransactions,
    assets,
    catalogs,
    departments,
    vendors,
    users,
    loading,
    error,
    refresh: load,
    createTicket,
    assignTicket,
    addVendorNote,
    resolveTicket,
    closeTicket,
    issueSpare,
    createGatePass,
    returnGatePass,
  };
}
