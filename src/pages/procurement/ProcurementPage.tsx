import { useState } from "react";
import { ClipboardList, Receipt, RefreshCw, ShoppingCart } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useProcurementData } from "@/hooks/useProcurementData";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody } from "@/components/ui/Card";
import { Banner } from "@/components/ui/Feedback";
import { Tabs } from "@/components/ui/Tabs";
import { ROLE_LABELS } from "@/config/navigation";
import { IndentsTab } from "@/pages/procurement/IndentsTab";
import { PurchaseOrdersTab } from "@/pages/procurement/PurchaseOrdersTab";
import { PaymentsTab } from "@/pages/procurement/PaymentsTab";

type ProcurementTabKey = "indents" | "orders" | "payments";

export function ProcurementPage() {
  const { appUser, role, hospitalId } = useAuth();
  const canViewPayments = role === "ACCOUNTS_ADMIN" || role === "SUPER_ADMIN";
  const canUploadPo = role === "PURCHASE_DEPT" || role === "SUPER_ADMIN";

  const data = useProcurementData({ hospitalId, appUser, canViewPayments });
  const [tab, setTab] = useState<ProcurementTabKey>("indents");

  const effectiveTab: ProcurementTabKey = tab === "payments" && !canViewPayments ? "indents" : tab;
  const departmentLabel =
    data.departments.find((row) => row.department_id === appUser?.department_id)?.dept_name ?? "your department";

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900">Indents & Procurement</h1>
            <Badge tone="clinical">Stage 3</Badge>
            {role ? <Badge tone="neutral">{ROLE_LABELS[role]}</Badge> : null}
          </div>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Department indent → HOD approval → Principal approval → purchase order upload → milestone payments.
            Documents stay in the private <code className="rounded bg-slate-100 px-1 text-[11px]">bmamms-documents</code>{" "}
            bucket.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void data.refresh()}
          disabled={data.loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-clinical-300 hover:text-clinical-700 disabled:opacity-60"
        >
          <RefreshCw className={`size-3.5 ${data.loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </button>
      </header>

      {data.error ? (
        <Banner tone="danger" title="Procurement data could not be loaded">
          {data.error}
        </Banner>
      ) : null}

      <Card>
        <CardBody className="py-0">
          <Tabs
            ariaLabel="Procurement tabs"
            active={effectiveTab}
            onChange={setTab}
            tabs={[
              {
                key: "indents",
                label: "Equipment indents",
                icon: <ClipboardList className="size-4" aria-hidden="true" />,
                badge: <Badge tone="neutral">{data.indents.length}</Badge>,
              },
              {
                key: "orders",
                label: "Purchase orders",
                icon: <ShoppingCart className="size-4" aria-hidden="true" />,
                badge: <Badge tone="neutral">{data.purchaseOrders.length}</Badge>,
              },
              ...(canViewPayments
                ? [
                    {
                      key: "payments" as const,
                      label: "Payment milestones",
                      icon: <Receipt className="size-4" aria-hidden="true" />,
                      badge: <Badge tone="neutral">{data.payments.length}</Badge>,
                    },
                  ]
                : []),
            ]}
          />
        </CardBody>
      </Card>

      {!role || !appUser ? (
        <Banner tone="warning">Your profile is still loading. Refresh the page if this persists.</Banner>
      ) : effectiveTab === "indents" ? (
        <IndentsTab
          indents={data.indents}
          catalogs={data.catalogs}
          loading={data.loading}
          role={role}
          appUser={appUser}
          departmentLabel={departmentLabel}
          onRaise={data.raiseIndent}
          onApprove={data.approveIndent}
          onReject={data.rejectIndent}
        />
      ) : effectiveTab === "orders" ? (
        <PurchaseOrdersTab
          indents={data.indents}
          purchaseOrders={data.purchaseOrders}
          vendors={data.vendors}
          appUser={appUser}
          canUpload={canUploadPo}
          onUpload={data.createPurchaseOrder}
        />
      ) : (
        <PaymentsTab
          payments={data.payments}
          purchaseOrders={data.purchaseOrders}
          assets={data.assets}
          onRecord={data.recordPayments}
        />
      )}

      {role === "BME_ENGINEER" ? (
        <Banner tone="info" title="Read-only procurement access">
          BME Engineering can review indents, POs and payment records for planning and vendor follow-up. Raising and
          approving indents stays with department HODs, the Principal and the purchase team.
        </Banner>
      ) : null}
    </div>
  );
}
