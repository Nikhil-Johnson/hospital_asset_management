import type { Database, Json } from "@/types/database";

export type { Database, Json };

type PublicSchema = Database["public"];
type PublicTables = PublicSchema["Tables"];

/** Every enum in public — one alias per concept, matching AGENTS.md §2. */
export type UserRole = PublicSchema["Enums"]["user_role"];
export type AssetCategory = PublicSchema["Enums"]["asset_category"];
export type RiskLevel = PublicSchema["Enums"]["risk_level"];
export type OperationalStatus = PublicSchema["Enums"]["operational_status"];
export type AmcCmcType = PublicSchema["Enums"]["amc_cmc_type"];
export type VendorType = PublicSchema["Enums"]["vendor_type"];
export type CustomFieldType = PublicSchema["Enums"]["custom_field_type"];
export type FundingCategory = PublicSchema["Enums"]["funding_category"];
export type IndentStatus = PublicSchema["Enums"]["indent_status"];
export type PaymentStatus = PublicSchema["Enums"]["payment_status"];
export type PmScheduleStatus = PublicSchema["Enums"]["pm_schedule_status"];
export type TicketPriority = PublicSchema["Enums"]["ticket_priority"];
export type TicketStatus = PublicSchema["Enums"]["ticket_status"];
export type GatePassPurpose = PublicSchema["Enums"]["gate_pass_purpose"];
export type GatePassStatus = PublicSchema["Enums"]["gate_pass_status"];
export type CalibrationStatus = PublicSchema["Enums"]["calibration_status"];
export type SpareTxnType = PublicSchema["Enums"]["spare_txn_type"];
export type TransferStatus = PublicSchema["Enums"]["asset_transfer_status"];
export type ShiftName = PublicSchema["Enums"]["shift_name"];
export type DecommissionStatus = PublicSchema["Enums"]["decommission_status"];
export type AuditAction = PublicSchema["Enums"]["audit_action"];

/** Table-name union + generic row accessors, handy for Stage 3 data layers. */
export type TableName = keyof PublicTables;
export type RowOf<T extends TableName> = PublicTables[T]["Row"];
export type InsertOf<T extends TableName> = PublicTables[T]["Insert"];
export type UpdateOf<T extends TableName> = PublicTables[T]["Update"];

/** Row aliases for all 23 tables (AGENTS.md §3). */
export type HospitalRow = RowOf<"hospitals">;
export type BuildingLocationRow = RowOf<"buildings_locations">;
export type DepartmentRow = RowOf<"departments">;
export type UserRow = RowOf<"users">;
export type MasterCatalogRow = RowOf<"master_equipment_catalog">;
export type VendorRow = RowOf<"vendors_agencies">;
export type CustomFieldDefinitionRow = RowOf<"custom_field_definitions">;
export type AssetRow = RowOf<"assets">;
export type IndentRow = RowOf<"equipment_indents">;
export type PurchaseOrderRow = RowOf<"purchase_orders">;
export type AssetPaymentRow = RowOf<"asset_payments">;
export type PmScheduleRow = RowOf<"pm_schedules">;
export type PmLogRow = RowOf<"pm_logs">;
export type BreakdownTicketRow = RowOf<"breakdown_tickets">;
export type GatePassRow = RowOf<"gate_passes">;
export type CalibrationRow = RowOf<"calibration_records">;
export type SpareRow = RowOf<"spares_inventory">;
export type SpareTransactionRow = RowOf<"spare_transactions">;
export type AssetTransferRow = RowOf<"asset_transfers">;
export type UtilizationLogRow = RowOf<"daily_utilization_logs">;
export type DecommissioningRow = RowOf<"decommissioning_records">;
export type AuditLogRow = RowOf<"audit_logs">;
export type NotificationRow = RowOf<"notifications_alerts">;

/** Insert aliases used by Stage 3/4 write flows. */
export type UserInsert = InsertOf<"users">;
export type AssetInsert = InsertOf<"assets">;
export type IndentInsert = InsertOf<"equipment_indents">;
export type TicketInsert = InsertOf<"breakdown_tickets">;
export type SpareTransactionInsert = InsertOf<"spare_transactions">;
export type AssetTransferInsert = InsertOf<"asset_transfers">;
