import { TextField } from "@/components/ui/TextField";
import { useAuth } from "@/context/AuthContext";
import { useMemo, useState, type FormEvent } from "react";
import { Mail, Pencil, Users } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass, selectClass } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { ROLE_LABELS } from "@/config/navigation";
import type { UserUpdateInput, useSettingsData } from "@/hooks/useSettingsData";
import { friendlyError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import type { UserRole, UserRow } from "@/types/bmamms";

type SettingsData = ReturnType<typeof useSettingsData>;
type Feedback = { tone: "success" | "danger"; message: string } | null;

const ROLES: UserRole[] = [
  "SUPER_ADMIN",
  "HOSPITAL_ADMIN",
  "BME_ENGINEER",
  "BME_STAFF",
  "DEPT_HOD",
  "DEPT_USER",
  "TECHNICIAN",
  "PURCHASE_DEPT",
  "ACCOUNTS_ADMIN",
];

function UserModal({
  user,
  data,
  onClose,
  onSubmit,
}: {
  user: UserRow;
  data: SettingsData;
  onClose: () => void;
  onSubmit: (input: UserUpdateInput) => Promise<void>;
}) {
  const [form, setForm] = useState({
    full_name: user.full_name,
    designation: user.designation ?? "",
    mobile: user.mobile ?? "",
    role: user.role,
    department_id: user.department_id ?? "",
    is_active: user.is_active,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        full_name: form.full_name,
        designation: form.designation || null,
        mobile: form.mobile || null,
        role: form.role,
        department_id: form.department_id || null,
        is_active: form.is_active,
      });
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Edit ${user.full_name}`}
      description="Role and department drive navigation access, default scope and approval rights."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="user-form" loading={saving}>
            Save user
          </Button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <FormGrid>
          <Field label="Full name" required htmlFor="user-name">
            <TextField rule="person"
              id="user-name"
              value={form.full_name}
              onValueChange={(draft) => setForm((prev) => ({ ...prev, full_name: draft }))}
              className={inputClass}
              required
            />
          </Field>
          <Field label="Email" htmlFor="user-email" hint="Login identity managed by Supabase Auth.">
            <input id="user-email" value={user.email} className={inputClass} disabled />
          </Field>
          <Field label="Designation" htmlFor="user-designation">
            <TextField rule="name"
              id="user-designation"
              value={form.designation}
              onValueChange={(draft) => setForm((prev) => ({ ...prev, designation: draft }))}
              className={inputClass}
              placeholder="e.g. Senior Biomedical Engineer"
            />
          </Field>
          <Field label="Mobile" htmlFor="user-mobile">
            <TextField rule="phone"
              id="user-mobile"
              value={form.mobile}
              onValueChange={(draft) => setForm((prev) => ({ ...prev, mobile: draft }))}
              className={inputClass}
            />
          </Field>
          <Field label="Role" required htmlFor="user-role">
            <select
              id="user-role"
              value={form.role}
              onChange={event => {
                const role = event.target.value as UserRole;
                setForm(prev => ({ ...prev, role, department_id: role === "TECHNICIAN"
                  ? data.departments.find(d => d.dept_code === "BME")?.department_id ?? "" : prev.department_id }));
              }}
              className={selectClass}
            >
              {ROLES.filter(r => user.role === "SUPER_ADMIN" ? r === "SUPER_ADMIN" : r !== "SUPER_ADMIN").map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Department" htmlFor="user-department" hint="Drives default scope for department roles.">
            <select
              id="user-department"
              disabled={form.role === "TECHNICIAN"}
              required={form.role === "DEPT_HOD" || form.role === "DEPT_USER"}
              value={form.department_id}
              onChange={(event) => setForm((prev) => ({ ...prev, department_id: event.target.value }))}
              className={selectClass}
            >
              <option value="">Not assigned</option>
              {data.departments.map((department) => (
                <option key={department.department_id} value={department.department_id}>
                  {department.dept_code} · {department.dept_name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Account state" htmlFor="user-active">
            <label
              htmlFor="user-active"
              className="flex h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-sm"
            >
              <input
                id="user-active"
                disabled={user.role === "SUPER_ADMIN"}
                type="checkbox"
                checked={form.is_active}
                onChange={(event) => setForm((prev) => ({ ...prev, is_active: event.target.checked }))}
                className="size-4 rounded border-slate-300 text-clinical-600 focus:ring-clinical-200"
              />
              Active users can sign in and appear in assignee lists
            </label>
          </Field>
        </FormGrid>
        <div className="grid gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600 sm:grid-cols-2">
          <p>
            <span className="font-semibold">Linked login account:</span>{" "}
            <span className="font-mono">{user.auth_user_id ?? "not linked"}</span>
          </p>
          <p>
            <span className="font-semibold">Last login:</span> {formatDateTime(user.last_login_at)}
          </p>
        </div>
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
          Auth identities are provisioned separately. Changing the role here updates the user profile and takes
          effect on the next page load.
        </p>
      </form>
    </Modal>
  );
}

export function UsersTab({ data }: { data: SettingsData }) {
  const { role } = useAuth();
  if (role !== "SUPER_ADMIN" && role !== "HOSPITAL_ADMIN") return null;
  return <UsersContent data={data} />;
}

function UsersContent({ data }: { data: SettingsData }) {
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const { role: viewerRole } = useAuth();
  const departmentMap = useMemo(
    () => new Map(data.departments.map((department) => [department.department_id, department])),
    [data.departments],
  );

  const roleCounts = useMemo(() => {
    const counts = new Map<UserRole, number>();
    for (const user of data.users) counts.set(user.role, (counts.get(user.role) ?? 0) + 1);
    return counts;
  }, [data.users]);

  return (
    <div className="space-y-4">
      {feedback ? (
        <Banner tone={feedback.tone} onDismiss={() => setFeedback(null)}>
          {feedback.message}
        </Banner>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {ROLES.filter((role) => (roleCounts.get(role) ?? 0) > 0).map((role) => (
          <span
            key={role}
            className="inline-flex items-center gap-1.5 py-1 text-[11px] font-semibold text-slate-600"
          >
            {ROLE_LABELS[role]}
            {roleCounts.get(role)}
          </span>
        ))}
      </div>

      <Card>
        <CardHeader
          title="Application users"
          description="Edit existing profiles here. A trusted administrator must provision new login credentials in Supabase Auth and a matching hospital profile."
        />
        <CardBody>
          <div className="overflow-x-auto rounded-lg border border-slate-100">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Name</th>
                  <th className="px-3 py-2.5">Email</th>
                  <th className="px-3 py-2.5">Role</th>
                  <th className="px-3 py-2.5">Department</th>
                  <th className="px-3 py-2.5">State</th>
                  <th className="px-3 py-2.5">Login linked</th>
                  <th className="px-3 py-2.5">Last login</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.users.map((user) => {
                  const department = user.department_id ? departmentMap.get(user.department_id) : null;
                  return (
                    <tr key={user.user_id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                          <Users className="size-3.5 text-slate-400" aria-hidden="true" />
                          {user.full_name}
                        </p>
                        <p className="text-[11px] text-slate-500">{user.designation ?? "Not set"}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                          <Mail className="size-3 text-slate-400" aria-hidden="true" />
                          {user.email}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-[12.5px] font-medium text-stone-600">
                        {ROLE_LABELS[user.role]}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">
                        {department ? `${department.dept_code} · ${department.dept_name}` : "Not set"}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge status tone={user.is_active ? "success" : "neutral"}>
                          {user.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        {user.auth_user_id ? (
                          <Badge status tone="success">Linked</Badge>
                        ) : (
                          <Badge status tone="warning">Pending</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-500">
                        {formatDateTime(user.last_login_at)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex justify-end">
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<Pencil className="size-3" aria-hidden="true" />}
                            disabled={user.role === "SUPER_ADMIN" && viewerRole !== "SUPER_ADMIN"}
                            onClick={() => setEditing(user)}
                          >
                            Edit
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      {editing ? (
        <UserModal
          key={editing.user_id}
          user={editing}
          data={data}
          onClose={() => setEditing(null)}
          onSubmit={async (input) => {
            await data.updateUser(editing.user_id, input);
            setEditing(null);
            setFeedback({ tone: "success", message: `${input.full_name} updated.` });
          }}
        />
      ) : null}
    </div>
  );
}
