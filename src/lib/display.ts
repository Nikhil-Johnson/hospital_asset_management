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
  HIGH: "warning",
  MEDIUM: "warning",
  LOW: "neutral",
};

export const STATUS_TONES: Record<OperationalStatus, BadgeTone> = {
  ACTIVE: "success",
  UNDER_MAINTENANCE: "warning",
  EXTERNAL_SERVICE: "warning",
  CONDEMNED: "danger",
  DISPOSED: "neutral",
};

export const INDENT_TONES: Record<IndentStatus, BadgeTone> = {
  PENDING_HOD: "warning",
  PENDING_PRINCIPAL: "success",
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
  EXTERNAL_SERVICE: "warning",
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

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: "Super Admin",
  HOSPITAL_ADMIN: "Hospital Admin",
  BME_ENGINEER: "Biomedical Engineer",
  BME_STAFF: "Biomedical Staff",
  DEPT_HOD: "Department HOD",
  DEPT_USER: "Department User",
  TECHNICIAN: "Technician",
  PURCHASE_DEPT: "Purchase Department",
  ACCOUNTS_ADMIN: "Accounts Admin",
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
  AMC_SERVICE_AGENCY: "AMC Service Agency",
  CALIBRATION_LAB: "Calibration Lab",
};

export const FUNDING_LABELS: Record<string, string> = {
  PLAN_FUND: "Plan Fund",
  CSR: "CSR",
  DONATION: "Donation",
  HOSPITAL_FUND: "Hospital Fund",
};

export const RISK_LABELS: Record<RiskLevel, string> = {
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};

export const OPERATIONAL_LABELS: Record<OperationalStatus, string> = {
  ACTIVE: "Active",
  UNDER_MAINTENANCE: "Under Maintenance",
  EXTERNAL_SERVICE: "External Service",
  CONDEMNED: "Condemned",
  DISPOSED: "Disposed",
};

export const INDENT_LABELS: Record<IndentStatus, string> = {
  PENDING_HOD: "Pending HOD Review",
  PENDING_PRINCIPAL: "Forwarded by HOD",
  APPROVED_FOR_PURCHASE: "Approved for Purchase",
  REJECTED: "Rejected",
  PO_UPLOADED: "PO Uploaded",
  FULFILLED: "Fulfilled",
};

export const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  PENDING: "Pending",
  PARTIALLY_PAID: "Partially Paid",
  FULLY_PAID: "Fully Paid",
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
  ESCALATED_TO_BREAKDOWN: "Escalated to Breakdown",
};

export const TICKET_PRIORITY_LABELS: Record<TicketPriority, string> = {
  CRITICAL: "Critical",
  HIGH: "High",
  NORMAL: "Normal",
};

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  OPEN: "Open",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In Progress",
  EXTERNAL_SERVICE: "External Service",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export const GATE_PASS_PURPOSE_LABELS: Record<GatePassPurpose, string> = {
  EXTERNAL_REPAIR: "External Repair",
  CALIBRATION: "Calibration",
  DEMO_RETURN: "Demo Return",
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
  DUE_SOON: "Due Soon",
  OVERDUE: "Overdue",
};

export const TRANSFER_TONES: Record<TransferStatus, BadgeTone> = {
  PENDING_HANDOVER: "warning",
  PENDING_RECEIPT: "warning",
  COMPLETED: "success",
  CANCELLED: "neutral",
};

export const TRANSFER_LABELS: Record<TransferStatus, string> = {
  PENDING_HANDOVER: "Pending Handover",
  PENDING_RECEIPT: "Pending Receipt",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const DECOMMISSION_LABELS: Record<DecommissionStatus, string> = {
  PENDING_APPROVAL: "Pending Approval",
  CONDEMNED: "Condemned",
  DISPOSED: "Disposed",
};

export const SPARE_TXN_LABELS: Record<SpareTxnType, string> = {
  STOCK_IN: "Stock Receipt",
  ISSUED_TO_TICKET: "Issued to Ticket",
  ADJUSTMENT: "Stock Adjustment",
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
  FULL_DAY: "Full Day",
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

const displayLabels: Record<string, string> = {
  ...ROLE_LABELS, ...OPERATIONAL_LABELS, ...TRANSFER_LABELS, ...DECOMMISSION_LABELS,
  ...INDENT_LABELS, ...PAYMENT_LABELS, ...PM_SCHEDULE_LABELS, ...TICKET_STATUS_LABELS,
  ...GATE_PASS_PURPOSE_LABELS, ...GATE_PASS_STATUS_LABELS, ...CALIBRATION_LABELS,
  ...SPARE_TXN_LABELS, ...SHIFT_LABELS, ...RISK_LABELS, ...TICKET_PRIORITY_LABELS,
  ...FUNDING_LABELS, ...VENDOR_TYPE_LABELS, ...CUSTOM_FIELD_TYPE_LABELS, ...AMC_LABELS,
  DUE: "Due",
  UPCOMING: "Upcoming",
  breakdown_tickets: "Breakdown service calls",
  current_department_id: "current department",
  current_location_id: "current location",
  operational_status: "operational status",
  current_stock: "current stock",
  purchase_cost: "purchase cost",
  hod_approved_by: "forwarded by HOD",
  hod_approved_at: "HOD forwarding time",
  auth_user_id: "linked login account",
};

export function labelOrHumanize(value: string | null | undefined): string {
  return value && Object.hasOwn(displayLabels, value) ? displayLabels[value]! : humanizeEnum(value);
}

/** Translate database tokens in system messages without changing the stored text. */
export function displayMessage(message: string): string {
  return message.replace(/[\u2013\u2014]/g, ",").replace(/\b[A-Z][A-Z_]+\b|\b[a-z]+(?:_[a-z]+)+\b/g, token =>
    Object.hasOwn(displayLabels, token) ? displayLabels[token]! : token.replaceAll("_", " "),
  );
}

export function formatCount(n: number, singular: string, plural = singular + "s") {
  return n.toLocaleString("en-IN") + " " + (n === 1 ? singular : plural);
}
