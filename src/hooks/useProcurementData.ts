import { assertNumber, limits } from "@/lib/numbers";
import { indentErrors, InvalidIndentPdf } from "@/lib/indentValidation";
import { uploadHospitalDocument } from "@/lib/storage";
import { friendlyError } from "@/lib/errors";
import { useCallback, useRef, useState } from "react";
import { useInitialLoad } from "./useInitialLoad";
import { supabase } from "@/lib/supabase";
import { nextIndentNumber } from "@/lib/assetCodes";
import type {
  AssetPaymentRow,
  AssetRow,
  DepartmentRow,
  FundingCategory,
  IndentRow,
  IndentStatus,
  MasterCatalogRow,
  PaymentStatus,
  PurchaseOrderRow,
  UserRow,
  VendorRow,
} from "@/types/bmamms";

export type IndentWithRefs = IndentRow & {
  catalog: MasterCatalogRow | null;
  department: DepartmentRow | null;
  requester: UserRow | null;
  po: PurchaseOrderRow | null;
  poVendor: VendorRow | null;
  registered_count: number;
};

export type PurchaseOrderWithRefs = PurchaseOrderRow & {
  vendor: VendorRow | null;
  indent: IndentRow | null;
  catalog: MasterCatalogRow | null;
  department: DepartmentRow | null;
};

export type AssetOption = Pick<
  AssetRow,
  "asset_id" | "permanent_asset_code" | "serial_number" | "catalog_id" | "po_id" | "indent_id" | "current_department_id"
>;

export type AssetPaymentWithRefs = AssetPaymentRow & {
  po: PurchaseOrderRow | null;
  asset: AssetOption | null;
  recorder: UserRow | null;
};

export type RaiseIndentInput = {
  catalog_id: string;
  quantity: number;
  funding_category: FundingCategory;
  approx_cost: number;
  justification: string;
  file: File;
};

export type PurchaseOrderInput = {
  indent_id: string;
  vendor_id: string;
  po_number: string;
  po_date: string;
  total_amount: number;
  po_document_url: string | null;
};

export type PaymentMilestoneInput = {
  milestone_label: string;
  amount_paid: number;
  payment_date: string;
  payment_mode: string | null;
  reference_no: string | null;
  payment_status: PaymentStatus;
  asset_id: string | null;
};

export type PaymentBatchInput = {
  po_id: string;
  milestones: PaymentMilestoneInput[];
};

/** Indent statuses exposed to PURCHASE_DEPT and ACCOUNTS_ADMIN. */
const APPROVED_STATUSES: IndentStatus[] = ["APPROVED_FOR_PURCHASE", "PO_UPLOADED", "FULFILLED"];

export function indentScopeForRole(role: UserRow["role"]): "department" | "approved" | "hospital" {
  if (role === "DEPT_HOD" || role === "DEPT_USER") return "department";
  if (role === "PURCHASE_DEPT" || role === "ACCOUNTS_ADMIN") return "approved";
  return "hospital";
}

export function useProcurementData({
  hospitalId,
  appUser,
  canViewPayments,
}: {
  hospitalId: string | null;
  appUser: UserRow | null;
  canViewPayments: boolean;
}) {
  const [indents, setIndents] = useState<IndentWithRefs[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderWithRefs[]>([]);
  const [payments, setPayments] = useState<AssetPaymentWithRefs[]>([]);
  const [catalogs, setCatalogs] = useState<MasterCatalogRow[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [assets, setAssets] = useState<AssetOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const { user_id: viewerId, role: viewerRole, department_id: viewerDepartment } = appUser ?? {};

  const load = useCallback(async () => {
    if (!hospitalId || !viewerId || !viewerRole) {
      setIndents([]);
      setPurchaseOrders([]);
      setPayments([]);
      return;
    }

    const requestId = ++requestRef.current;
    setError(null);

    try {
      const scope = indentScopeForRole(viewerRole);
      if (scope === "department" && !viewerDepartment) {
        throw new Error("Your profile has no department, so no indents can be shown.");
      }

      let indentQuery = supabase
        .from("equipment_indents")
        .select("*")
        .eq("hospital_id", hospitalId)
        .eq("is_deleted", false)
        .order("created_at", { ascending: false });

      if (scope === "department") {
        indentQuery = indentQuery.eq("department_id", viewerDepartment!);
      } else if (scope === "approved") {
        indentQuery = indentQuery.in("status", APPROVED_STATUSES);
      }

      const [indentResult, catalogResult, vendorResult, departmentResult, userResult, poResult, assetResult] =
        await Promise.all([
          indentQuery,
          supabase
            .from("master_equipment_catalog")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("equipment_name", { ascending: true }),
          supabase
            .from("vendors_agencies")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("vendor_name", { ascending: true }),
          supabase
            .from("departments")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("dept_name", { ascending: true }),
          supabase.from("users").select("*").eq("hospital_id", hospitalId).eq("is_deleted", false),
          supabase
            .from("purchase_orders")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("po_date", { ascending: false }),
          supabase
            .from("assets")
            .select(
              "asset_id, permanent_asset_code, serial_number, catalog_id, po_id, indent_id, current_department_id",
            )
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false),
        ]);

      for (const result of [indentResult, catalogResult, vendorResult, departmentResult, userResult, poResult, assetResult]) {
        if (result.error) throw new Error(result.error.message);
      }

      let paymentRows: AssetPaymentRow[] = [];
      if (canViewPayments) {
        const paymentResult = await supabase
          .from("asset_payments")
          .select("*")
          .eq("hospital_id", hospitalId)
          .eq("is_deleted", false)
          .order("payment_date", { ascending: false });
        if (paymentResult.error) throw new Error(paymentResult.error.message);
        paymentRows = paymentResult.data ?? [];
      }

      if (requestId !== requestRef.current) return;

      const catalogRows = catalogResult.data ?? [];
      const vendorRows = vendorResult.data ?? [];
      const departmentRows = departmentResult.data ?? [];
      const userRows = userResult.data ?? [];
      const poRows = poResult.data ?? [];
      const assetRows = (assetResult.data ?? []) as AssetOption[];

      const catalogMap = new Map(catalogRows.map((row) => [row.catalog_id, row]));
      const vendorMap = new Map(vendorRows.map((row) => [row.vendor_id, row]));
      const departmentMap = new Map(departmentRows.map((row) => [row.department_id, row]));
      const userMap = new Map(userRows.map((row) => [row.user_id, row]));
      const poById = new Map(poRows.map((row) => [row.po_id, row]));
      const poByIndent = new Map<string, PurchaseOrderRow>();
      for (const po of poRows) {
        if (!poByIndent.has(po.indent_id)) poByIndent.set(po.indent_id, po);
      }

      const registeredByIndent = new Map<string, number>();
      for (const asset of assetRows) {
        if (!asset.indent_id) continue;
        registeredByIndent.set(asset.indent_id, (registeredByIndent.get(asset.indent_id) ?? 0) + 1);
      }

      const enrichedIndents: IndentWithRefs[] = (indentResult.data ?? []).map((indent) => {
        const po = poByIndent.get(indent.indent_id) ?? null;
        return {
          ...indent,
          catalog: catalogMap.get(indent.catalog_id) ?? null,
          department: departmentMap.get(indent.department_id) ?? null,
          requester: userMap.get(indent.requested_by) ?? null,
          po,
          poVendor: po ? (vendorMap.get(po.vendor_id) ?? null) : null,
          registered_count: registeredByIndent.get(indent.indent_id) ?? 0,
        };
      });

      const enrichedOrders: PurchaseOrderWithRefs[] = poRows.map((po) => {
        const indent = enrichedIndents.find((row) => row.indent_id === po.indent_id) ?? null;
        return {
          ...po,
          vendor: vendorMap.get(po.vendor_id) ?? null,
          indent: indent ? { ...indent } : null,
          catalog: indent?.catalog ?? null,
          department: indent?.department ?? null,
        };
      });

      const visibleOrders =
        scope === "department"
          ? enrichedOrders.filter((po) =>
              enrichedIndents.some((indent) => indent.indent_id === po.indent_id),
            )
          : enrichedOrders;

      const enrichedPayments: AssetPaymentWithRefs[] = paymentRows.map((payment) => ({
        ...payment,
        po: poById.get(payment.po_id) ?? null,
        asset: payment.asset_id
          ? (assetRows.find((row) => row.asset_id === payment.asset_id) ?? null)
          : null,
        recorder: userMap.get(payment.recorded_by) ?? null,
      }));

      setIndents(enrichedIndents);
      setCatalogs(catalogRows);
      setVendors(vendorRows);
      setDepartments(departmentRows);
      setPurchaseOrders(visibleOrders);
      setPayments(enrichedPayments);
      setAssets(assetRows);
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof Error ? friendlyError(cause) : "Could not load procurement data.");
      return false;
    }
  }, [hospitalId, viewerId, viewerRole, viewerDepartment, canViewPayments]);

  const loading = useInitialLoad(load);

  const raiseIndent = useCallback(
    async (input: RaiseIndentInput) => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");
      if (!appUser.department_id) throw new Error("Your profile has no department; an indent cannot be raised.");
      if (appUser.role !== "DEPT_HOD" && appUser.role !== "DEPT_USER") {
        throw new Error("Only Department Users and HODs can raise an indent.");
      }

      const invalid = Object.values(indentErrors(input)).find(Boolean);
      if (invalid) throw new Error(invalid);
      if (await input.file.slice(0, 5).text() !== "%PDF-") {
        throw new InvalidIndentPdf("The selected file does not have a valid PDF header.");
      }
      const upload = await uploadHospitalDocument({
        hospitalId,
        folder: "indents",
        file: input.file,
      });

      const status: IndentStatus = appUser.role === "DEPT_HOD" ? "PENDING_PRINCIPAL" : "PENDING_HOD";
      let lastError: Error | null = null;

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const indentNo = await nextIndentNumber(hospitalId);
        const { error: insertError } = await supabase.from("equipment_indents").insert({
          hospital_id: hospitalId,
          indent_no: indentNo,
          department_id: appUser.department_id,
          catalog_id: input.catalog_id,
          requested_by: appUser.user_id,
          quantity: input.quantity,
          funding_category: input.funding_category,
          approx_cost: input.approx_cost,
          justification: input.justification.trim(),
          supporting_doc_url: upload.path,
          status,
          hod_approved_by: appUser.role === "DEPT_HOD" ? appUser.user_id : null,
          hod_approved_at: appUser.role === "DEPT_HOD" ? new Date().toISOString() : null,
        });

        if (!insertError) {
          await load();
          return indentNo;
        }
        lastError = new Error(insertError.message);
        if (insertError.code !== "23505") break;
      }

      throw lastError ?? new Error("Could not raise the indent.");
    },
    [appUser, hospitalId, load],
  );

  const approveIndent = useCallback(
    async (indent: IndentRow, approver: UserRow, level: "HOD" | "PRINCIPAL") => {
      if (!hospitalId) throw new Error("No hospital context is available.");
      const now = new Date().toISOString();
      const patch =
        level === "HOD"
          ? {
              status: "PENDING_PRINCIPAL" as IndentStatus,
              hod_approved_by: approver.user_id,
              hod_approved_at: now,
              rejection_remarks: null,
            }
          : {
              status: "APPROVED_FOR_PURCHASE" as IndentStatus,
              principal_approved_by: approver.user_id,
              principal_approved_at: now,
              rejection_remarks: null,
            };

      const { error: updateError } = await supabase
        .from("equipment_indents")
        .update(patch)
        .eq("indent_id", indent.indent_id)
        .eq("hospital_id", hospitalId);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, load],
  );

  const rejectIndent = useCallback(
    async (indent: IndentRow, remarks: string) => {
      if (!hospitalId) throw new Error("No hospital context is available.");
      const trimmed = remarks.trim();
      if (trimmed.length < 5) throw new Error("Add rejection remarks (at least 5 characters).");

      const { error: updateError } = await supabase
        .from("equipment_indents")
        .update({ status: "REJECTED" as IndentStatus, rejection_remarks: trimmed })
        .eq("indent_id", indent.indent_id)
        .eq("hospital_id", hospitalId);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, load],
  );

  const createPurchaseOrder = useCallback(
    async (input: PurchaseOrderInput) => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");

      assertNumber(input.total_amount, limits.amount);
      const { error: insertError } = await supabase.from("purchase_orders").insert({
        hospital_id: hospitalId,
        indent_id: input.indent_id,
        vendor_id: input.vendor_id,
        po_number: input.po_number.trim(),
        po_date: input.po_date,
        total_amount: input.total_amount,
        po_document_url: input.po_document_url,
        uploaded_by: appUser.user_id,
      });
      if (insertError) throw new Error(insertError.message);

      const { error: statusError } = await supabase
        .from("equipment_indents")
        .update({ status: "PO_UPLOADED" as IndentStatus })
        .eq("indent_id", input.indent_id)
        .eq("hospital_id", hospitalId);

      await load();
      if (statusError) {
        throw new Error(
          `The PO was saved, but the indent could not be marked PO Uploaded: ${statusError.message}`,
        );
      }
    },
    [appUser, hospitalId, load],
  );

  const recordPayments = useCallback(
    async ({ po_id, milestones }: PaymentBatchInput) => {
      if (!hospitalId || !appUser) throw new Error("No signed-in user context is available.");
      if (milestones.length === 0) throw new Error("Add at least one payment milestone.");

      for (const milestone of milestones) assertNumber(milestone.amount_paid, limits.amount);
      const rows = milestones.map((milestone) => ({
        hospital_id: hospitalId,
        po_id,
        asset_id: milestone.asset_id,
        milestone_label: milestone.milestone_label.trim() || null,
        amount_paid: milestone.amount_paid,
        payment_date: milestone.payment_date,
        payment_mode: milestone.payment_mode,
        reference_no: milestone.reference_no,
        payment_status: milestone.payment_status,
        recorded_by: appUser.user_id,
      }));

      const { error: insertError } = await supabase.from("asset_payments").insert(rows);
      if (insertError) throw new Error(insertError.message);
      await load();
    },
    [appUser, hospitalId, load],
  );

  return {
    indents,
    purchaseOrders,
    payments,
    catalogs,
    vendors,
    departments,
    assets,
    loading,
    error,
    refresh: load,
    raiseIndent,
    approveIndent,
    rejectIndent,
    createPurchaseOrder,
    recordPayments,
  };
}
