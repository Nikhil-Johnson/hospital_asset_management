import { useState } from "react";
import { Boxes, Layers, RefreshCw, Truck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useMastersData } from "@/hooks/useMastersData";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody } from "@/components/ui/Card";
import { Banner } from "@/components/ui/Feedback";
import { Tabs } from "@/components/ui/Tabs";
import { ROLE_LABELS } from "@/config/navigation";
import { CatalogTab } from "@/pages/masters/CatalogTab";
import { VendorsTab } from "@/pages/masters/VendorsTab";

type MastersTabKey = "catalog" | "vendors";

const MASTER_EDIT_ROLES = new Set(["SUPER_ADMIN", "HOSPITAL_ADMIN", "BME_ENGINEER"]);

export function MastersPage() {
  const { role, hospitalId } = useAuth();
  const [tab, setTab] = useState<MastersTabKey>("catalog");
  const data = useMastersData(hospitalId);

  const canEdit = role ? MASTER_EDIT_ROLES.has(role) : false;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900">Master Catalog & Vendors</h1>
            <Badge tone="clinical">Stage 3</Badge>
            {role ? <Badge tone="neutral">{ROLE_LABELS[role]}</Badge> : null}
          </div>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            The catalogue every indent starts from, with historical breakdown counts per model, plus the vendor and
            agency directory used by procurement and maintenance.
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
        <Banner tone="danger" title="Master data could not be loaded">
          {data.error}
        </Banner>
      ) : null}

      <Card>
        <CardBody className="py-0">
          <Tabs
            ariaLabel="Master data tabs"
            active={tab}
            onChange={setTab}
            tabs={[
              {
                key: "catalog",
                label: "Equipment & furniture catalog",
                icon: <Boxes className="size-4" aria-hidden="true" />,
                badge: <Badge tone="neutral">{data.catalogs.length}</Badge>,
              },
              {
                key: "vendors",
                label: "Vendors & service agencies",
                icon: <Truck className="size-4" aria-hidden="true" />,
                badge: <Badge tone="neutral">{data.vendors.length}</Badge>,
              },
            ]}
          />
        </CardBody>
      </Card>

      {tab === "catalog" ? (
        <CatalogTab
          catalogs={data.catalogs}
          loading={data.loading}
          canEdit={canEdit}
          onCreate={data.createCatalog}
          onUpdate={data.updateCatalog}
          onDelete={data.softDeleteCatalog}
        />
      ) : (
        <VendorsTab
          vendors={data.vendors}
          loading={data.loading}
          canEdit={canEdit}
          onCreate={data.createVendor}
          onUpdate={data.updateVendor}
          onDelete={data.softDeleteVendor}
        />
      )}

      {!canEdit ? (
        <Banner tone="info" title="Read-only access">
          <span className="inline-flex items-center gap-1.5">
            <Layers className="size-3.5" aria-hidden="true" />
            Your role can browse the catalogue and vendor directory. Only SUPER_ADMIN, HOSPITAL_ADMIN and
            BME_ENGINEER can add, edit or soft-delete master records.
          </span>
        </Banner>
      ) : null}
    </div>
  );
}
