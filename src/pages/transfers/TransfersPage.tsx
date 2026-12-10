import { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  CheckCircle2,
  Plus,
  Recycle,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  useTransfersData,
  type DecommissionWithRefs,
  type TransferWithRefs,
} from "@/hooks/useTransfersData";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Form";
import { ConfirmDialog } from "@/components/ui/Modal";
import { SummaryTile } from "@/components/ui/SummaryTile";
import { Tabs } from "@/components/ui/Tabs";
import { DocumentLink } from "@/components/documents/DocumentLink";
import { ROLE_LABELS } from "@/config/navigation";
import {
  DECOMMISSION_LABELS,
  DECOMMISSION_TONES,
  TRANSFER_LABELS,
  TRANSFER_TONES,
} from "@/lib/display";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { InitiateTransferModal } from "@/pages/transfers/InitiateTransferModal";
import { DisposeModal, InitiateDecommissionModal } from "@/pages/transfers/DecommissionModals";

type TransfersTab = "transfers" | "decommission";

type PendingAction =
  | { kind: "ack"; transfer: TransferWithRefs }
  | { kind: "complete"; transfer: TransferWithRefs }
  | { kind: "approve"; record: DecommissionWithRefs };

export function TransfersPage() {
  const { appUser, role, hospitalId } = useAuth();
  const data = useTransfersData(hospitalId, appUser);

  const [tab, setTab] = useState<TransfersTab>("transfers");
  const [transferOpen, setTransferOpen] = useState(false);
  const [decommissionOpen, setDecommissionOpen] = useState(false);
  const [disposeTarget, setDisposeTarget] = useState<DecommissionWithRefs | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; message: string } | null>(null);

  const canInitiateTransfer = role === "BME_ENGINEER" || role === "BME_STAFF";
  const canInitiateDecommission = role === "BME_ENGINEER";
  const canApprove = role === "HOSPITAL_ADMIN" || role === "SUPER_ADMIN";

  const transferStats = useMemo(
    () => ({
      handover: data.transfers.filter((row) => row.transfer_status === "PENDING_HANDOVER").length,
      receipt: data.transfers.filter((row) => row.transfer_status === "PENDING_RECEIPT").length,
      completed: data.transfers.filter((row) => row.transfer_status === "COMPLETED").length,
    }),
    [data.transfers],
  );

  const decommissionStats = useMemo(
    () => ({
      pending: data.decommissions.filter((row) => row.status === "PENDING_APPROVAL").length,
      condemned: data.decommissions.filter((row) => row.status === "CONDEMNED").length,
      disposed: data.decommissions.filter((row) => row.status === "DISPOSED").length,
    }),
    [data.decommissions],
  );

  function canAck(transfer: TransferWithRefs) {
    return role === "DEPT_HOD" && transfer.from_department_id === appUser?.department_id;
  }

  function canComplete(transfer: TransferWithRefs) {
    if (role === "BME_ENGINEER" || role === "SUPER_ADMIN") return true;
    return role === "DEPT_HOD" && transfer.to_department_id === appUser?.department_id;
  }

  async function runAction() {
    if (!pendingAction) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      if (pendingAction.kind === "ack") {
        await data.acknowledgeHandover(pendingAction.transfer);
        setFeedback({ tone: "success", message: "Handover acknowledged. Transfer is now pending receipt." });
      } else if (pendingAction.kind === "complete") {
        await data.completeTransfer(pendingAction.transfer);
        setFeedback({
          tone: "success",
          message: "Transfer completed. Asset department and location updated; permanent code unchanged.",
        });
      } else {
        await data.approveDecommission(pendingAction.record);
        setFeedback({ tone: "success", message: "Asset condemned. Operational status set to CONDEMNED." });
      }
      setPendingAction(null);
    } catch (cause) {
      setFeedback({
        tone: "danger",
        message: cause instanceof Error ? cause.message : "The action could not be completed.",
      });
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900">Transfers & Condemnation</h1>
            <Badge tone="clinical">Stage 4</Badge>
            {role ? <Badge tone="neutral">{ROLE_LABELS[role]}</Badge> : null}
          </div>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Two-way HOD handover and receipt, plus the condemnation → disposal workflow. Custody moves; the
            <code className="mx-1 rounded bg-slate-100 px-1 text-[11px]">permanent_asset_code</code> never does.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void data.refresh()}
            disabled={data.loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-clinical-300 hover:text-clinical-700 disabled:opacity-60"
          >
            <RefreshCw className={`size-3.5 ${data.loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          {tab === "transfers" && canInitiateTransfer ? (
            <Button size="sm" icon={<Plus className="size-3.5" aria-hidden="true" />} onClick={() => setTransferOpen(true)}>
              Initiate transfer
            </Button>
          ) : tab === "decommission" && canInitiateDecommission ? (
            <Button
              size="sm"
              variant="danger"
              icon={<ShieldAlert className="size-3.5" aria-hidden="true" />}
              onClick={() => setDecommissionOpen(true)}
            >
              Initiate condemnation
            </Button>
          ) : null}
        </div>
      </header>

      {data.error ? (
        <Banner tone="danger" title="Transfers could not be loaded">
          {data.error}
        </Banner>
      ) : null}
      {feedback ? (
        <Banner tone={feedback.tone} onDismiss={() => setFeedback(null)}>
          {feedback.message}
        </Banner>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tab === "transfers" ? (
          <>
            <SummaryTile label="Pending handover" value={transferStats.handover} hint="Awaiting outgoing HOD" tone="warning" />
            <SummaryTile label="Pending receipt" value={transferStats.receipt} hint="Awaiting receiving HOD" />
            <SummaryTile label="Completed" value={transferStats.completed} hint="Custody updated" tone="success" />
            <SummaryTile label="Total transfers" value={data.transfers.length} hint="Visible to your role" tone="neutral" />
          </>
        ) : (
          <>
            <SummaryTile label="Pending approval" value={decommissionStats.pending} hint="Awaiting admin sign-off" tone="warning" />
            <SummaryTile label="Condemned" value={decommissionStats.condemned} hint="Approved, not yet disposed" tone="danger" />
            <SummaryTile label="Disposed" value={decommissionStats.disposed} hint="Final disposal logged" tone="success" />
            <SummaryTile label="Total records" value={data.decommissions.length} hint="Visible to your role" tone="neutral" />
          </>
        )}
      </div>

      <Card>
        <CardBody className="py-0">
          <Tabs
            ariaLabel="Transfers tabs"
            active={tab}
            onChange={setTab}
            tabs={[
              {
                key: "transfers",
                label: "Asset transfers",
                icon: <ArrowLeftRight className="size-4" aria-hidden="true" />,
                badge: <Badge tone="neutral">{data.transfers.length}</Badge>,
              },
              {
                key: "decommission",
                label: "Decommissioning & disposal",
                icon: <Recycle className="size-4" aria-hidden="true" />,
                badge: <Badge tone="neutral">{data.decommissions.length}</Badge>,
              },
            ]}
          />
        </CardBody>
      </Card>

      {tab === "transfers" ? (
        <Card>
          <CardHeader
            title="Transfer register"
            description={
              role === "DEPT_HOD"
                ? "Transfers leaving or entering your department. Acknowledge outgoing handovers and confirm incoming receipts."
                : "PENDING_HANDOVER → PENDING_RECEIPT → COMPLETED. Completion updates the asset's custodian department and location."
            }
            action={<Badge tone="clinical">{data.transfers.length} records</Badge>}
          />
          <CardBody>
            {data.transfers.length === 0 ? (
              <EmptyState
                icon={ArrowLeftRight}
                title={data.loading ? "Loading transfers…" : "No transfers yet"}
                description={
                  canInitiateTransfer
                    ? "Initiate a transfer to move custody between departments."
                    : "Transfers are initiated by BME_ENGINEER or BME_STAFF."
                }
                action={
                  canInitiateTransfer ? (
                    <Button size="sm" onClick={() => setTransferOpen(true)}>
                      Initiate the first transfer
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-100">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Asset</th>
                      <th className="px-3 py-2.5">Movement</th>
                      <th className="px-3 py-2.5">Effective</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">Acknowledgements</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.transfers.map((transfer) => (
                      <tr key={transfer.transfer_id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5">
                          <p className="font-mono text-xs font-bold text-clinical-700">
                            {transfer.asset?.permanent_asset_code ?? "—"}
                          </p>
                          <p className="mt-0.5 font-semibold text-slate-800">
                            {transfer.catalog?.equipment_name ?? "—"}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Initiated by {transfer.initiator?.full_name ?? "—"}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">
                          <p className="font-semibold text-slate-800">
                            {transfer.from_department?.dept_name ?? "—"} → {transfer.to_department?.dept_name ?? "—"}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {transfer.from_location?.room_ward_name ?? "—"} → {transfer.to_location?.room_ward_name ?? "—"}
                          </p>
                          {transfer.transfer_reason ? (
                            <p className="mt-0.5 max-w-[240px] truncate text-[11px] italic text-slate-500">
                              {transfer.transfer_reason}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">
                          {formatDate(transfer.effective_from)}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge tone={TRANSFER_TONES[transfer.transfer_status]}>
                            {TRANSFER_LABELS[transfer.transfer_status]}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-600">
                          <p>Out: {transfer.from_hod?.full_name ?? "—"}</p>
                          <p className="text-slate-500">{formatDateTime(transfer.from_hod_ack_at)}</p>
                          <p className="mt-1">In: {transfer.to_hod?.full_name ?? "—"}</p>
                          <p className="text-slate-500">{formatDateTime(transfer.to_hod_ack_at)}</p>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {transfer.transfer_status === "PENDING_HANDOVER" && canAck(transfer) ? (
                            <Button
                              size="sm"
                              onClick={() => setPendingAction({ kind: "ack", transfer })}
                            >
                              Acknowledge handover
                            </Button>
                          ) : transfer.transfer_status === "PENDING_RECEIPT" && canComplete(transfer) ? (
                            <Button
                              size="sm"
                              variant="success"
                              icon={<CheckCircle2 className="size-3.5" aria-hidden="true" />}
                              onClick={() => setPendingAction({ kind: "complete", transfer })}
                            >
                              Confirm receipt
                            </Button>
                          ) : (
                            <span className="text-[11px] italic text-slate-400">
                              {transfer.transfer_status === "COMPLETED" ? "Finalised" : "Awaiting HOD"}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader
            title="Decommissioning & disposal"
            description="PENDING_APPROVAL → CONDEMNED → DISPOSED. Approval and disposal update the asset's operational_status."
            action={<Badge tone="clinical">{data.decommissions.length} records</Badge>}
          />
          <CardBody>
            {data.decommissions.length === 0 ? (
              <EmptyState
                icon={Recycle}
                title={data.loading ? "Loading condemnation records…" : "No condemnation records"}
                description={
                  canInitiateDecommission
                    ? "Initiate condemnation for assets that are beyond economical repair."
                    : "Condemnation is initiated by BME_ENGINEER and approved by hospital admins."
                }
                action={
                  canInitiateDecommission ? (
                    <Button size="sm" variant="danger" onClick={() => setDecommissionOpen(true)}>
                      Initiate condemnation
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-100">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Asset</th>
                      <th className="px-3 py-2.5">Reason</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">Approval</th>
                      <th className="px-3 py-2.5">Disposal</th>
                      <th className="px-3 py-2.5">Document</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.decommissions.map((record) => (
                      <tr key={record.decommission_id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5">
                          <p className="font-mono text-xs font-bold text-clinical-700">
                            {record.asset?.permanent_asset_code ?? "—"}
                          </p>
                          <p className="mt-0.5 font-semibold text-slate-800">
                            {record.catalog?.equipment_name ?? "—"}
                          </p>
                          <p className="text-[11px] text-slate-500">{record.department?.dept_name ?? "—"}</p>
                        </td>
                        <td className="px-3 py-2.5 max-w-[260px] text-xs text-slate-600">
                          <p className="whitespace-pre-wrap">{record.reason}</p>
                          <p className="mt-1 text-[11px] text-slate-500">
                            Initiated by {record.initiator?.full_name ?? "—"} · {formatDateTime(record.created_at)}
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge tone={DECOMMISSION_TONES[record.status]}>
                            {DECOMMISSION_LABELS[record.status]}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-600">
                          <p>{record.approver?.full_name ?? "—"}</p>
                          <p className="text-slate-500">{formatDateTime(record.approved_at)}</p>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-600">
                          {record.disposal_method ? (
                            <>
                              <p className="font-semibold text-slate-800">{record.disposal_method}</p>
                              <p className="text-slate-500">{formatDate(record.disposal_date)}</p>
                              <p>Salvage: {formatCurrency(record.scrap_value)}</p>
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <DocumentLink path={record.condemnation_doc_url} label="Condemnation doc" />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {record.status === "PENDING_APPROVAL" && canApprove ? (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => setPendingAction({ kind: "approve", record })}
                            >
                              Approve condemnation
                            </Button>
                          ) : record.status === "CONDEMNED" && canApprove ? (
                            <Button size="sm" variant="secondary" onClick={() => setDisposeTarget(record)}>
                              Log disposal
                            </Button>
                          ) : (
                            <span className="text-[11px] italic text-slate-400">
                              {record.status === "DISPOSED" ? "Closed" : "Awaiting admin"}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {transferOpen ? (
        <InitiateTransferModal
          assets={data.assets}
          departments={data.departments}
          locations={data.locations}
          catalogs={data.catalogs}
          onClose={() => setTransferOpen(false)}
          onSubmit={async (input) => {
            await data.initiateTransfer(input);
            setFeedback({
              tone: "success",
              message: "Transfer initiated. The outgoing HOD can now acknowledge the handover.",
            });
          }}
        />
      ) : null}

      {decommissionOpen && hospitalId ? (
        <InitiateDecommissionModal
          hospitalId={hospitalId}
          assets={data.assets}
          catalogs={data.catalogs}
          onClose={() => setDecommissionOpen(false)}
          onSubmit={async (assetId, remarks, documentPath) => {
            await data.initiateDecommission(assetId, remarks, documentPath);
            setFeedback({
              tone: "success",
              message: "Condemnation submitted for hospital admin approval.",
            });
          }}
        />
      ) : null}

      {disposeTarget ? (
        <DisposeModal
          record={disposeTarget}
          onClose={() => setDisposeTarget(null)}
          onSubmit={async (input) => {
            await data.disposeAsset(disposeTarget, input);
            setFeedback({
              tone: "success",
              message: `${disposeTarget.asset?.permanent_asset_code ?? "Asset"} marked DISPOSED.`,
            });
          }}
        />
      ) : null}

      <ConfirmDialog
        open={pendingAction !== null}
        busy={actionBusy}
        tone={pendingAction?.kind === "approve" ? "danger" : "primary"}
        title={
          pendingAction?.kind === "ack"
            ? "Acknowledge handover"
            : pendingAction?.kind === "complete"
              ? "Confirm receipt"
              : "Approve condemnation"
        }
        message={
          pendingAction?.kind === "ack"
            ? `Confirm that ${pendingAction.transfer.asset?.permanent_asset_code ?? "the asset"} has been handed over by ${pendingAction.transfer.from_department?.dept_name ?? "your department"}?`
            : pendingAction?.kind === "complete"
              ? `Confirm receipt of ${pendingAction.transfer.asset?.permanent_asset_code ?? "the asset"} in ${pendingAction.transfer.to_department?.dept_name ?? "your department"}? Custody and location will be updated.`
              : pendingAction?.kind === "approve"
                ? `Approve condemnation of ${pendingAction.record.asset?.permanent_asset_code ?? "this asset"}? Its operational status becomes CONDEMNED.`
                : ""
        }
        confirmLabel={
          pendingAction?.kind === "ack"
            ? "Acknowledge"
            : pendingAction?.kind === "complete"
              ? "Confirm receipt"
              : "Approve"
        }
        onCancel={() => setPendingAction(null)}
        onConfirm={() => void runAction()}
      />

      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-500">
        <ArrowLeftRight className="size-4 shrink-0 text-clinical-600" aria-hidden="true" />
        Transfers update only <code className="rounded bg-slate-100 px-1">current_department_id</code> and{" "}
        <code className="rounded bg-slate-100 px-1">current_location_id</code> when receipt is confirmed.
      </div>
    </div>
  );
}
