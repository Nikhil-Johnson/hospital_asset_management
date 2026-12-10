import type { BadgeTone } from "@/components/ui/Badge";
import type {
  AmcCmcType,
  CalibrationStatus,
  CustomFieldType,
  DecommissionStatus,
  GatePassPurpose,
  GatePassStatus,
  IndentStatus,
  OperationalStatus,
  PaymentStatus,
  PmScheduleStatus,
  RiskLevel,
  ShiftName,
  SpareTxnType,
  TicketPriority,
  TicketStatus,
  TransferStatus,
  UserRole,
  VendorType,
} from "@/types/bmamms";
import { humanizeEnum } from "@/lib/format";

export const RISK_TONES: Record<RiskLevel, BadgeTone> = {
  HIGH: "danger",
  MEDIUM: "warning",
  LOW: "success",
};

export const STATUS_TONES: Record<OperationalStatus, BadgeTone> = {
  ACTIVE: "success",
  UNDER_MAINTENANCE: "warning",
  EXTERNAL_SERVICE: "info",
  CONDEMNED: "danger",
  DISPOSED: "neutral",
};

export const INDENT_TONES: Record<IndentStatus, BadgeTone> = {
  PENDING_HOD: "warning",
  PENDING_PRINCIPAL: "info",
  APPROVED_FOR_PURCHASE: "success",
  REJECTED: "danger",
  PO_UPLOADED: "clinical",
  FULFILLED: "neutral",
};

export const PAYMENT_TONES: Record<PaymentStatus, BadgeTone> = {
  PENDING: "warning",
  PARTIALLY_PAID: "info",
  FULLY_PAID: "success",
};

export const TICKET_PRIORITY_TONES: Record<TicketPriority, BadgeTone> = {
  CRITICAL: "danger",
  HIGH: "warning",
  NORMAL: "neutral",
};

export const TICKET_STATUS_TONES: Record<TicketStatus, BadgeTone> = {
  OPEN: "warning",
  ASSIGNED: "info",
  IN_PROGRESS: "clinical",
  EXTERNAL_SERVICE: "info",
  RESOLVED: "success",
  CLOSED: "neutral",
};

export const AMC_TONES: Record<AmcCmcType, BadgeTone> = {
  NONE: "neutral",
  WARRANTY: "success",
  AMC: "clinical",
  CMC: "info",
};

export const DECOMMISSION_TONES: Record<DecommissionStatus, BadgeTone> = {
  PENDING_APPROVAL: "warning",
  CONDEMNED: "danger",
  DISPOSED: "neutral",
};

export const ROLE_TONES: Record<UserRole, BadgeTone> = {
  SUPER_ADMIN: "danger",
  HOSPITAL_ADMIN: "clinical",
  BME_ENGINEER: "info",
  BME_STAFF: "info",
  DEPT_HOD: "warning",
  DEPT_USER: "neutral",
  TECHNICIAN: "neutral",
  PURCHASE_DEPT: "success",
  ACCOUNTS_ADMIN: "success",
};

export const VENDOR_TYPE_LABELS: Record<VendorType, string> = {
  MANUFACTURER: "Manufacturer",
  SUPPLIER: "Supplier",
  AMC_SERVICE_AGENCY: "AMC service agency",
  CALIBRATION_LAB: "Calibration lab",
};

export const FUNDING_LABELS: Record<string, string> = {
  PLAN_FUND: "Plan fund",
  CSR: "CSR",
  DONATION: "Donation",
  HOSPITAL_FUND: "Hospital fund",
};

export const RISK_LABELS: Record<RiskLevel, string> = {
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};

export const OPERATIONAL_LABELS: Record<OperationalStatus, string> = {
  ACTIVE: "Active",
  UNDER_MAINTENANCE: "Under maintenance",
  EXTERNAL_SERVICE: "External service",
  CONDEMNED: "Condemned",
  DISPOSED: "Disposed",
};

export const INDENT_LABELS: Record<IndentStatus, string> = {
  PENDING_HOD: "Pending HOD",
  PENDING_PRINCIPAL: "Pending Principal",
  APPROVED_FOR_PURCHASE: "Approved for purchase",
  REJECTED: "Rejected",
  PO_UPLOADED: "PO uploaded",
  FULFILLED: "Fulfilled",
};

export const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  PENDING: "Pending",
  PARTIALLY_PAID: "Partially paid",
  FULLY_PAID: "Fully paid",
};

export const AMC_LABELS: Record<AmcCmcType, string> = {
  NONE: "None",
  WARRANTY: "Warranty",
  AMC: "AMC",
  CMC: "CMC",
};

/* ── Stage 4: maintenance, calibration, inventory, transfers, utilization ─── */

export const PM_SCHEDULE_TONES: Record<PmScheduleStatus, BadgeTone> = {
  SCHEDULED: "info",
  OVERDUE: "danger",
  COMPLETED: "success",
  ESCALATED_TO_BREAKDOWN: "warning",
};

export const PM_SCHEDULE_LABELS: Record<PmScheduleStatus, string> = {
  SCHEDULED: "Scheduled",
  OVERDUE: "Overdue",
  COMPLETED: "Completed",
  ESCALATED_TO_BREAKDOWN: "Escalated to breakdown",
};

export const TICKET_PRIORITY_LABELS: Record<TicketPriority, string> = {
  CRITICAL: "Critical",
  HIGH: "High",
  NORMAL: "Normal",
};

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  OPEN: "Open",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In progress",
  EXTERNAL_SERVICE: "External service",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export const GATE_PASS_PURPOSE_LABELS: Record<GatePassPurpose, string> = {
  EXTERNAL_REPAIR: "Repair / warranty replacement",
  CALIBRATION: "Calibration",
  DEMO_RETURN: "Demo return",
};

export const GATE_PASS_STATUS_TONES: Record<GatePassStatus, BadgeTone> = {
  OUTWARD: "warning",
  RETURNED: "success",
};

export const GATE_PASS_STATUS_LABELS: Record<GatePassStatus, string> = {
  OUTWARD: "Outward",
  RETURNED: "Returned",
};

export const CALIBRATION_TONES: Record<CalibrationStatus, BadgeTone> = {
  VALID: "success",
  DUE_SOON: "warning",
  OVERDUE: "danger",
};

export const CALIBRATION_LABELS: Record<CalibrationStatus, string> = {
  VALID: "Valid",
  DUE_SOON: "Due soon",
  OVERDUE: "Overdue",
};

export const TRANSFER_TONES: Record<TransferStatus, BadgeTone> = {
  PENDING_HANDOVER: "warning",
  PENDING_RECEIPT: "info",
  COMPLETED: "success",
  CANCELLED: "neutral",
};

export const TRANSFER_LABELS: Record<TransferStatus, string> = {
  PENDING_HANDOVER: "Pending handover",
  PENDING_RECEIPT: "Pending receipt",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const DECOMMISSION_LABELS: Record<DecommissionStatus, string> = {
  PENDING_APPROVAL: "Pending approval",
  CONDEMNED: "Condemned",
  DISPOSED: "Disposed",
};

export const SPARE_TXN_LABELS: Record<SpareTxnType, string> = {
  STOCK_IN: "Stock in",
  ISSUED_TO_TICKET: "Issued to ticket",
  ADJUSTMENT: "Adjustment",
};

export const SPARE_TXN_TONES: Record<SpareTxnType, BadgeTone> = {
  STOCK_IN: "success",
  ISSUED_TO_TICKET: "warning",
  ADJUSTMENT: "info",
};

export const SHIFT_LABELS: Record<ShiftName, string> = {
  MORNING: "Morning",
  EVENING: "Evening",
  NIGHT: "Night",
  FULL_DAY: "Full day",
};

/** Dynamic attribute types, including the Stage-5 BOOLEAN addition. */
export const CUSTOM_FIELD_TYPE_LABELS: Record<CustomFieldType, string> = {
  TEXT: "Text",
  NUMBER: "Number",
  DATE: "Date",
  DROPDOWN: "Dropdown",
  BOOLEAN: "Yes / No",
};

export const CUSTOM_FIELD_TYPE_TONES: Record<CustomFieldType, BadgeTone> = {
  TEXT: "neutral",
  NUMBER: "info",
  DATE: "warning",
  DROPDOWN: "clinical",
  BOOLEAN: "success",
};

export function labelOrHumanize(value: string | null | undefined): string {
  return humanizeEnum(value);
}
