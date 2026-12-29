import { RefreshButton } from "@/components/ui/RefreshButton";
import { Navigate, useSearchParams } from "react-router-dom";
import { Building2, ListChecks, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useSettingsData } from "@/hooks/useSettingsData";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody } from "@/components/ui/Card";
import { Banner, Spinner } from "@/components/ui/Feedback";
import { Tabs, type TabDefinition } from "@/components/ui/Tabs";
import { AuditLogsTab } from "@/pages/settings/AuditLogsTab";
import { CustomFieldsTab } from "@/pages/settings/CustomFieldsTab";
import { StructureTab } from "@/pages/settings/StructureTab";
import { UsersTab } from "@/pages/settings/UsersTab";

type SettingsTabKey = "structure" | "fields" | "users" | "audit";

const TAB_KEYS: SettingsTabKey[] = ["structure", "fields", "users", "audit"];

export function SettingsPage() {
  const { role, hospitalId } = useAuth();
  const [params] = useSearchParams();
  if (role === "BME_ENGINEER") {
    if (params.get("tab") !== "audit") return <Navigate replace to="/settings?tab=audit" />;
    return <AuditLogsTab hospitalId={hospitalId} />;
  }
  if (role !== "SUPER_ADMIN" && role !== "HOSPITAL_ADMIN") return null;
  return <AdminSettings key={role} hospitalId={hospitalId} />;
}

function AdminSettings({ hospitalId }: { hospitalId: string | null }) {
  const settings = useSettingsData(hospitalId);
  const [params, setParams] = useSearchParams();

  const requested = params.get("tab") as SettingsTabKey | null;
  const tab: SettingsTabKey = requested && TAB_KEYS.includes(requested) ? requested : "structure";

  const tabs: ReadonlyArray<TabDefinition<SettingsTabKey>> = [
    {
      key: "structure",
      label: "Structure",
      icon: <Building2 className="size-4" aria-hidden="true" />,
      description: "Hospital profile, departments and buildings/locations.",
    },
    {
      key: "fields",
      label: "Custom fields",
      icon: <ListChecks className="size-4" aria-hidden="true" />,
      badge: <Badge tone="neutral">{settings.customFields.length}</Badge>,
      description: "Dynamic asset attributes including boolean Yes/No fields.",
    },
    {
      key: "users",
      label: "Users & roles",
      icon: <Users className="size-4" aria-hidden="true" />,
      badge: <Badge tone="neutral">{settings.users.length}</Badge>,
      description: "Application users, role assignment and account state.",
    },
    {
      key: "audit",
      label: "Audit logs",
      icon: <ShieldCheck className="size-4" aria-hidden="true" />,
      description: "Append-only audit trail with field-level JSON diffs.",
    },
  ];

  function selectTab(key: SettingsTabKey) {
    const next = new URLSearchParams(params);
    next.set("tab", key);
    setParams(next, { replace: true });
  }

  return (
    <div data-refresh-scope className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-serif text-3xl font-semibold tracking-tight text-stone-900">System Settings &amp; Audit Logs</h1>
          </div>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Hospital structure, custom device fields, user access and audit history.
          </p>
        </div>
        {tab !== "audit" && <RefreshButton onRefresh={settings.refresh} disabled={settings.loading} />}
      </header>

      {settings.error ? (
        <Banner tone="danger" title="Settings could not be loaded">
          {settings.error}
        </Banner>
      ) : null}

      <Tabs tabs={tabs} active={tab} onChange={selectTab} ariaLabel="Settings sections" />

      {settings.loading && !settings.hospital ? (
        <Card>
          <CardBody>
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Spinner className="size-4 text-clinical-600" />
              Loading hospital settings…
            </div>
          </CardBody>
        </Card>
      ) : (
        <>
          {tab === "structure" ? <StructureTab data={settings} /> : null}
          {tab === "fields" ? <CustomFieldsTab data={settings} /> : null}
          {tab === "users" ? <UsersTab data={settings} /> : null}
          {tab === "audit" ? <AuditLogsTab hospitalId={hospitalId} /> : null}
        </>
      )}
    </div>
  );
}
