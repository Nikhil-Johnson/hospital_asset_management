import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  PackagePlus,
  Plus,
  RefreshCw,
  Search,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useSparesData } from "@/hooks/useSparesData";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button, inputClass, selectClass } from "@/components/ui/Form";
import { SummaryTile } from "@/components/ui/SummaryTile";
import { ROLE_LABELS } from "@/config/navigation";
import { SPARE_TXN_LABELS, SPARE_TXN_TONES } from "@/lib/display";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { AddSpareModal, StockMovementModal } from "@/pages/spares/SpareModals";
import type { SpareRow } from "@/types/bmamms";

export function SparesPage() {
  const { appUser, role, hospitalId } = useAuth();
  const data = useSparesData(hospitalId, appUser);

  const [search, setSearch] = useState("");
  const [ledgerSpare, setLedgerSpare] = useState("ALL");
  const [addOpen, setAddOpen] = useState(false);
  const [movement, setMovement] = useState<{ spare: SpareRow; mode: "IN" | "ADJUST" } | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; message: string } | null>(null);

  const canManage = ["BME_ENGINEER", "BME_STAFF", "TECHNICIAN", "SUPER_ADMIN"].includes(role ?? "");
  const readOnlyReorder = role === "PURCHASE_DEPT";

  const catalogMap = useMemo(
    () => new Map(data.catalogs.map((catalog) => [catalog.catalog_id, catalog])),
    [data.catalogs],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return data.spares.filter((spare) => {
      if (!term) return true;
      return [spare.spare_code, spare.spare_name, catalogMap.get(spare.compatible_catalog_id ?? "")?.equipment_name]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(term));
    });
  }, [catalogMap, data.spares, search]);

  const stats = useMemo(() => {
    const low = data.spares.filter((spare) => spare.current_stock <= spare.reorder_level);
    return {
      skus: data.spares.length,
      low: low.length,
      out: data.spares.filter((spare) => spare.current_stock === 0).length,
      value: data.spares.reduce((sum, spare) => sum + spare.current_stock * (spare.unit_cost ?? 0), 0),
      lowList: low,
    };
  }, [data.spares]);

  const ledger = useMemo(
    () =>
      data.transactions.filter((txn) => ledgerSpare === "ALL" || txn.spare_id === ledgerSpare),
    [data.transactions, ledgerSpare],
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900">Biomedical Spares Inventory</h1>
            <Badge tone="clinical">Stage 4</Badge>
            {role ? <Badge tone="neutral">{ROLE_LABELS[role]}</Badge> : null}
          </div>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Stock levels, reorder alerts and the append-only transaction ledger. Every movement is a{" "}
            <code className="rounded bg-slate-100 px-1 text-[11px]">spare_transactions</code> row — triggers deduct stock
            and raise low-stock alerts.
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
          {canManage ? (
            <Button size="sm" icon={<Plus className="size-3.5" aria-hidden="true" />} onClick={() => setAddOpen(true)}>
              Add spare
            </Button>
          ) : null}
        </div>
      </header>

      {data.error ? (
        <Banner tone="danger" title="Spares inventory could not be loaded">
          {data.error}
        </Banner>
      ) : null}
      {feedback ? (
        <Banner tone={feedback.tone} onDismiss={() => setFeedback(null)}>
          {feedback.message}
        </Banner>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile label="SKUs tracked" value={stats.skus} hint="Soft-deleted spares excluded" />
        <SummaryTile label="At / below reorder" value={stats.low} hint="Trigger writes low-stock alerts" tone="warning" />
        <SummaryTile label="Out of stock" value={stats.out} hint="Cannot be issued to a ticket" tone="danger" />
        <SummaryTile
          label="Stock value"
          value={formatCurrency(stats.value)}
          hint="current_stock × unit_cost"
          tone="success"
        />
      </div>

      {stats.lowList.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          Low stock:
          {stats.lowList.map((spare) => (
            <Badge key={spare.spare_id} tone={spare.current_stock === 0 ? "danger" : "warning"}>
              {spare.spare_code} · {spare.current_stock}/{spare.reorder_level}
            </Badge>
          ))}
        </div>
      ) : null}

      <Card>
        <CardHeader
          title="Stock master"
          description={
            readOnlyReorder
              ? "Read-only reorder view for the purchase department."
              : "Rows at or below reorder level are highlighted; zero stock is shown in rose."
          }
          action={<Badge tone="clinical">{filtered.length} shown</Badge>}
        />
        <CardBody className="space-y-3">
          <div className="relative max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search spare code, name or compatible equipment…"
              className={`${inputClass} pl-9`}
              aria-label="Search spares"
            />
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Boxes}
              title={data.loading ? "Loading spares…" : "No spare parts match"}
              description={
                data.loading
                  ? "Reading spares_inventory and the stock ledger."
                  : canManage
                    ? "Add a spare SKU, then record a stock receipt to bring in the opening quantity."
                    : "No spares are registered yet."
              }
              action={
                canManage && data.spares.length === 0 ? (
                  <Button size="sm" onClick={() => setAddOpen(true)}>
                    Add the first spare
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Spare</th>
                    <th className="px-3 py-2.5">Compatible equipment</th>
                    <th className="px-3 py-2.5">Stock</th>
                    <th className="px-3 py-2.5">Reorder</th>
                    <th className="px-3 py-2.5">Unit cost</th>
                    <th className="px-3 py-2.5">Stock value</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((spare) => {
                    const low = spare.current_stock <= spare.reorder_level;
                    const zero = spare.current_stock === 0;
                    const rowClass = zero
                      ? "bg-rose-50/70"
                      : low
                        ? "bg-amber-50/70"
                        : "hover:bg-slate-50/70";
                    return (
                      <tr key={spare.spare_id} className={rowClass}>
                        <td className="px-3 py-2.5">
                          <p className="font-mono text-xs font-bold text-clinical-700">{spare.spare_code}</p>
                          <p className="mt-0.5 font-semibold text-slate-800">{spare.spare_name}</p>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">
                          {spare.compatible_catalog_id
                            ? (catalogMap.get(spare.compatible_catalog_id)?.equipment_name ?? "—")
                            : "—"}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge tone={zero ? "danger" : low ? "warning" : "success"}>
                            {spare.current_stock} in stock
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">{spare.reorder_level}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">{formatCurrency(spare.unit_cost)}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">
                          {formatCurrency(spare.current_stock * (spare.unit_cost ?? 0))}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {canManage ? (
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="success"
                                onClick={() => setMovement({ spare, mode: "IN" })}
                              >
                                Stock in
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setMovement({ spare, mode: "ADJUST" })}
                              >
                                Adjust
                              </Button>
                            </div>
                          ) : (
                            <span className="text-[11px] italic text-slate-400">Read-only</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <Banner tone="info" title="Stock is trigger-owned">
            <code className="rounded bg-white/70 px-1">spares_inventory.current_stock</code> is never written directly.
            Every receipt, issue and adjustment is a <code className="rounded bg-white/70 px-1">spare_transactions</code>{" "}
            row; the database trigger applies it, blocks negative issues and raises low-stock alerts for BME_ENGINEER.
          </Banner>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Stock ledger"
          description="Append-only spare_transactions. Issued rows show as negative movements."
          action={
            <div className="flex items-center gap-2">
              <select
                value={ledgerSpare}
                onChange={(event) => setLedgerSpare(event.target.value)}
                className={`${selectClass} w-auto`}
                aria-label="Filter ledger by spare"
              >
                <option value="ALL">All spares</option>
                {data.spares.map((spare) => (
                  <option key={spare.spare_id} value={spare.spare_id}>
                    {spare.spare_code}
                  </option>
                ))}
              </select>
              <Badge tone="neutral">{ledger.length} rows</Badge>
            </div>
          }
        />
        <CardBody>
          {ledger.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No transactions yet"
              description="Record a stock receipt or issue a spare against a service call."
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">When</th>
                    <th className="px-3 py-2">Spare</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Quantity</th>
                    <th className="px-3 py-2">By</th>
                    <th className="px-3 py-2">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledger.map((txn) => (
                    <tr key={txn.spare_txn_id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 text-[11px] text-slate-600">{formatDateTime(txn.transacted_at)}</td>
                      <td className="px-3 py-2 text-xs text-slate-700">
                        <span className="font-mono text-[11px] font-bold text-clinical-700">
                          {txn.spare?.spare_code ?? "—"}
                        </span>
                        <span className="block text-[11px] text-slate-500">{txn.spare?.spare_name ?? ""}</span>
                      </td>
                      <td className="px-3 py-2">
                        <Badge tone={SPARE_TXN_TONES[txn.txn_type]}>{SPARE_TXN_LABELS[txn.txn_type]}</Badge>
                      </td>
                      <td
                        className={`px-3 py-2 text-xs font-semibold ${
                          txn.quantity > 0 ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {txn.quantity > 0 ? `+${txn.quantity}` : txn.quantity}
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-600">{txn.actor?.full_name ?? "—"}</td>
                      <td className="px-3 py-2 text-xs text-slate-600">{txn.remarks ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {addOpen ? (
        <AddSpareModal
          catalogs={data.catalogs}
          onClose={() => setAddOpen(false)}
          onSubmit={async (input) => {
            await data.addSpare(input);
            setFeedback({
              tone: "success",
              message: `${input.spareCode.toUpperCase()} added at zero stock. Record a stock receipt to load the opening quantity.`,
            });
          }}
        />
      ) : null}

      {movement ? (
        <StockMovementModal
          spare={movement.spare}
          mode={movement.mode}
          onClose={() => setMovement(null)}
          onSubmit={async (quantity, remarks) => {
            if (movement.mode === "IN") {
              await data.recordStockIn(movement.spare.spare_id, quantity, remarks);
            } else {
              await data.recordAdjustment(movement.spare.spare_id, quantity, remarks);
            }
            setFeedback({
              tone: "success",
              message:
                movement.mode === "IN"
                  ? `Stock receipt recorded for ${movement.spare.spare_code}. The trigger updated current_stock.`
                  : `Adjustment recorded for ${movement.spare.spare_code}.`,
            });
          }}
        />
      ) : null}

      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-500">
        <PackagePlus className="size-4 shrink-0 text-clinical-600" aria-hidden="true" />
        Purchasing can use this read-only view to see what needs reordering. Stock receipts are recorded by BME stores.
      </div>
    </div>
  );
}
