import { RefreshButton } from "@/components/ui/RefreshButton";
import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useProcurementData } from "@/hooks/useProcurementData";
import { Card, CardBody } from "@/components/ui/Card";
import { Banner } from "@/components/ui/Feedback";
import { Tabs } from "@/components/ui/Tabs";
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
    <div data-refresh-scope className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-stone-900">Indents & Procurement</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Department indent → HOD review → Principal approval → purchase order upload → milestone payments.
          </p>
        </div>
        <RefreshButton onRefresh={data.refresh} disabled={data.loading} />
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
              },
              {
                key: "orders",
                label: "Purchase orders",
              },
              ...(canViewPayments
                ? [
                    {
                      key: "payments" as const,
                      label: "Payment milestones",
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

    </div>
  );
}
