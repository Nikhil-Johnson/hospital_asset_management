import { useHospitalScope } from "@/context/HospitalScopeContext";
import { TextField } from "@/components/ui/TextField";
import { useAuth } from "@/context/AuthContext";
import { useMemo, useState, type FormEvent } from "react";
import { Building2, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Banner, EmptyState } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, inputClass, selectClass } from "@/components/ui/Form";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import type {
  DepartmentInput,
  HospitalInput,
  LocationInput,
  useSettingsData,
} from "@/hooks/useSettingsData";
import { friendlyError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { ROLE_LABELS } from "@/config/navigation";
import type {
  BuildingLocationRow,
  DepartmentRow,
  HospitalRow,
  UserRow,
} from "@/types/bmamms";

type SettingsData = ReturnType<typeof useSettingsData>;
type Feedback = { tone: "success" | "danger"; message: string } | null;

function HospitalProfileCard({
  hospital,
  onSave,
}: {
  hospital: HospitalRow;
  onSave?: (input: HospitalInput) => Promise<void>;
}) {
  const [form, setForm] = useState({
    name: hospital.name,
    email: hospital.contact_email ?? "",
    address: hospital.address ?? "",
    city: hospital.city ?? "",
    state: hospital.state ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const { refreshHospitals } = useHospitalScope();
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!onSave) return;
    if (!form.name.trim()) {
      setFeedback({ tone: "danger", message: "Hospital name cannot be empty." });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await onSave({
        name: form.name,
        contact_email: form.email,
        address: form.address || null,
        city: form.city || null,
        state: form.state || null,
      });
      await refreshHospitals();
      setFeedback({ tone: "success", message: "Hospital profile saved." });
    } catch (cause) {
      setFeedback({ tone: "danger", message: friendlyError(cause) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Hospital profile"
        description="The hospital code cannot be changed."
      />
      <CardBody>
        <form onSubmit={submit}>
          <fieldset disabled={!onSave} className="space-y-4">
            {feedback ? (
              <Banner tone={feedback.tone} onDismiss={() => setFeedback(null)}>
                {feedback.message}
              </Banner>
            ) : null}
            <FormGrid>
              <Field label="Hospital name" required htmlFor="hospital-name">
                <TextField rule="title" required
                  id="hospital-name"
                  value={form.name}
                  onValueChange={(draft) => setForm((prev) => ({ ...prev, name: draft }))}
                  className={inputClass}
                />
              </Field>
              <Field
                label="Hospital code"
                htmlFor="hospital-code"
                hint="Identifies the current hospital and cannot be edited."
              >
                <input id="hospital-code" value={hospital.code} disabled className={inputClass} />
              </Field>
              <Field label="Contact email" htmlFor="hospital-email">
                <TextField rule="email" type="email" id="hospital-email" value={form.email} className={inputClass}
                  onValueChange={email => setForm(prev => ({ ...prev, email }))} />
              </Field>
              <Field label="Address" htmlFor="hospital-address">
                <TextField rule="address"
                  id="hospital-address"
                  value={form.address}
                  onValueChange={(draft) => setForm((prev) => ({ ...prev, address: draft }))}
                  className={inputClass}
                />
              </Field>
              <Field label="City" htmlFor="hospital-city">
                <TextField rule="name"
                  id="hospital-city"
                  value={form.city}
                  onValueChange={(draft) => setForm((prev) => ({ ...prev, city: draft }))}
                  className={inputClass}
                />
              </Field>
              <Field label="State" htmlFor="hospital-state">
                <TextField rule="name"
                  id="hospital-state"
                  value={form.state}
                  onValueChange={(draft) => setForm((prev) => ({ ...prev, state: draft }))}
                  className={inputClass}
                />
              </Field>
            </FormGrid>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[10px] text-slate-400">Hospital ID: {hospital.hospital_id}</p>
              {onSave && <Button type="submit" size="sm" loading={saving}>
                Save profile
              </Button>}
            </div>
          </fieldset>
        </form>
      </CardBody>
    </Card>
  );
}

function DepartmentModal({
  department,
  users,
  onClose,
  onSubmit,
}: {
  department: DepartmentRow | null;
  users: UserRow[];
  onClose: () => void;
  onSubmit: (input: DepartmentInput) => Promise<void>;
}) {
  const [form, setForm] = useState({
    dept_code: department?.dept_code ?? "",
    dept_name: department?.dept_name ?? "",
    hod_user_id: department?.hod_user_id ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        dept_code: form.dept_code,
        dept_name: form.dept_name,
        hod_user_id: form.hod_user_id || null,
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
      title={department ? `Edit ${department.dept_name}` : "Add department"}
      description="Departments carry the permanent asset code prefix and scope HOD/user visibility."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="department-form" loading={saving}>
            {department ? "Save department" : "Create department"}
          </Button>
        </>
      }
    >
      <form id="department-form" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <FormGrid>
          <Field label="Department code" required htmlFor="dept-code" hint="e.g. CAR, NEU, RAD, BME">
            <TextField rule="department"
              id="dept-code"
              value={form.dept_code}
              onValueChange={(draft) => setForm((prev) => ({ ...prev, dept_code: draft }))}
              className={inputClass}
              required
            />
          </Field>
          <Field label="Department name" required htmlFor="dept-name">
            <TextField rule="title"
              id="dept-name"
              value={form.dept_name}
              onValueChange={(draft) => setForm((prev) => ({ ...prev, dept_name: draft }))}
              className={inputClass}
              required
            />
          </Field>
          <Field label="Head of department" htmlFor="dept-hod" className="sm:col-span-2">
            <select
              id="dept-hod"
              value={form.hod_user_id}
              onChange={(event) => setForm((prev) => ({ ...prev, hod_user_id: event.target.value }))}
              className={selectClass}
            >
              <option value="">Not assigned</option>
              {users.map((user) => (
                <option key={user.user_id} value={user.user_id}>
                  {user.full_name} · {ROLE_LABELS[user.role]}
                </option>
              ))}
            </select>
          </Field>
        </FormGrid>
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
          Changing the department code does not rewrite existing permanent asset codes. Those are permanent.
        </p>
      </form>
    </Modal>
  );
}

function LocationModal({
  location,
  onClose,
  onSubmit,
}: {
  location: BuildingLocationRow | null;
  onClose: () => void;
  onSubmit: (input: LocationInput) => Promise<void>;
}) {
  const [form, setForm] = useState({
    building_name: location?.building_name ?? "",
    floor: location?.floor ?? "",
    room_ward_name: location?.room_ward_name ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        building_name: form.building_name,
        floor: form.floor || null,
        room_ward_name: form.room_ward_name || null,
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
      title={location ? "Edit location" : "Add building / location"}
      description="Locations are used for asset placement and transfer handovers."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="location-form" loading={saving}>
            {location ? "Save location" : "Create location"}
          </Button>
        </>
      }
    >
      <form id="location-form" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <FormGrid>
          <Field label="Building" required htmlFor="location-building">
            <TextField rule="name"
              id="location-building"
              value={form.building_name}
              onValueChange={(draft) => setForm((prev) => ({ ...prev, building_name: draft }))}
              className={inputClass}
              required
            />
          </Field>
          <Field label="Floor" htmlFor="location-floor">
            <TextField rule="floor"
              id="location-floor"
              value={form.floor}
              onValueChange={(draft) => setForm((prev) => ({ ...prev, floor: draft }))}
              className={inputClass}
              placeholder="e.g. 2nd floor"
            />
          </Field>
          <Field label="Room / ward" htmlFor="location-room" className="sm:col-span-2">
            <TextField rule="name"
              id="location-room"
              value={form.room_ward_name}
              onValueChange={(draft) => setForm((prev) => ({ ...prev, room_ward_name: draft }))}
              className={inputClass}
              placeholder="e.g. CCU, CT suite, BME workshop"
            />
          </Field>
        </FormGrid>
      </form>
    </Modal>
  );
}

export function StructureTab({ data }: { data: SettingsData }) {
  const { role } = useAuth();
  if (role !== "SUPER_ADMIN" && role !== "HOSPITAL_ADMIN") return null;
  return <StructureContent data={data} canEdit={role === "SUPER_ADMIN"} />;
}

function StructureContent({ data, canEdit }: { data: SettingsData; canEdit: boolean }) {
  const [departmentModal, setDepartmentModal] = useState<{ department: DepartmentRow | null } | null>(null);
  const [locationModal, setLocationModal] = useState<{ location: BuildingLocationRow | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    { kind: "department"; row: DepartmentRow } | { kind: "location"; row: BuildingLocationRow } | null
  >(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [busy, setBusy] = useState(false);

  const userMap = useMemo(() => new Map(data.users.map((user) => [user.user_id, user])), [data.users]);
  const assetCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const asset of data.assets) {
      counts.set(asset.current_department_id, (counts.get(asset.current_department_id) ?? 0) + 1);
    }
    return counts;
  }, [data.assets]);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    setFeedback(null);
    try {
      if (deleteTarget.kind === "department") {
        await data.softDeleteDepartment(deleteTarget.row.department_id);
        setFeedback({
          tone: "success",
          message: `${deleteTarget.row.dept_name} soft-deleted. No row was removed from the database.`,
        });
      } else {
        await data.softDeleteLocation(deleteTarget.row.location_id);
        setFeedback({
          tone: "success",
          message: `Location ${deleteTarget.row.building_name} soft-deleted.`,
        });
      }
      setDeleteTarget(null);
    } catch (cause) {
      setFeedback({ tone: "danger", message: friendlyError(cause) });
      setDeleteTarget(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {feedback ? (
        <Banner tone={feedback.tone} onDismiss={() => setFeedback(null)}>
          {feedback.message}
        </Banner>
      ) : null}

      {data.hospital ? (
        <HospitalProfileCard
          key={data.hospital.updated_at}
          hospital={data.hospital}
          onSave={canEdit ? data.updateHospital : undefined}
        />
      ) : null}

      <Card>
        <CardHeader
          title="Departments"
          description="Custodian departments, asset-code prefixes and HOD assignment."
          action={
            <div className="flex items-center gap-2">
              {canEdit && (
                <Button
                  size="sm"
                  icon={<Plus className="size-3.5" aria-hidden="true" />}
                  onClick={() => setDepartmentModal({ department: null })}
                >
                  Add department
                </Button>
              )}
            </div>
          }
        />
        <CardBody>
          {data.departments.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No departments yet"
              description="Create the first department to start registering assets."
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Code</th>
                    <th className="px-3 py-2.5">Department</th>
                    <th className="px-3 py-2.5">HOD</th>
                    <th className="px-3 py-2.5 text-right">Assets</th>
                    <th className="px-3 py-2.5">Updated</th>
                    {canEdit && <th className="px-3 py-2.5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.departments.map((department) => {
                    const hod = department.hod_user_id ? userMap.get(department.hod_user_id) : null;
                    const count = assetCounts.get(department.department_id) ?? 0;
                    return (
                      <tr key={department.department_id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 font-mono text-xs font-bold text-clinical-700">
                          {department.dept_code}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-800">{department.dept_name}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">
                          {hod ? `${hod.full_name} · ${ROLE_LABELS[hod.role]}` : "Not assigned"}
                        </td>
                        <td className="px-3 py-2.5 text-right text-xs tabular-nums text-slate-700">{count}</td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-500">
                          {formatDateTime(department.updated_at)}
                        </td>
                        {canEdit && (
                          <td className="px-3 py-2.5">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={<Pencil className="size-3" aria-hidden="true" />}
                                onClick={() => setDepartmentModal({ department })}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={<Trash2 className="size-3 text-rose-600" aria-hidden="true" />}
                                disabled={count > 0}
                                title={count > 0 ? "Transfer or re-home this department's assets first." : undefined}
                                onClick={() => setDeleteTarget({ kind: "department", row: department })}
                              >
                                Delete
                              </Button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Buildings & locations"
          description="Rooms and wards used for asset custody and transfer handovers."
          action={
            <div className="flex items-center gap-2">
              {canEdit && (
                <Button
                  size="sm"
                  icon={<Plus className="size-3.5" aria-hidden="true" />}
                  onClick={() => setLocationModal({ location: null })}
                >
                  Add location
                </Button>
              )}
            </div>
          }
        />
        <CardBody>
          {data.locations.length === 0 ? (
            <EmptyState
              icon={MapPin}
              title="No locations yet"
              description="Add buildings, floors and rooms so assets can be located precisely."
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Building</th>
                    <th className="px-3 py-2.5">Floor</th>
                    <th className="px-3 py-2.5">Room / ward</th>
                    <th className="px-3 py-2.5">Updated</th>
                    {canEdit && <th className="px-3 py-2.5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.locations.map((location) => (
                    <tr key={location.location_id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-semibold text-slate-800">{location.building_name}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">{location.floor ?? "Not set"}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">{location.room_ward_name ?? "Not set"}</td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-500">
                        {formatDateTime(location.updated_at)}
                      </td>
                      {canEdit && (
                        <td className="px-3 py-2.5">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={<Pencil className="size-3" aria-hidden="true" />}
                              onClick={() => setLocationModal({ location })}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={<Trash2 className="size-3 text-rose-600" aria-hidden="true" />}
                              onClick={() => setDeleteTarget({ kind: "location", row: location })}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {canEdit && departmentModal ? (
        <DepartmentModal
          department={departmentModal.department}
          users={data.users}
          onClose={() => setDepartmentModal(null)}
          onSubmit={async (input) => {
            if (departmentModal.department) {
              await data.updateDepartment(departmentModal.department.department_id, input);
            } else {
              await data.createDepartment(input);
            }
            setDepartmentModal(null);
            setFeedback({ tone: "success", message: `Department ${input.dept_name} saved.` });
          }}
        />
      ) : null}

      {canEdit && locationModal ? (
        <LocationModal
          location={locationModal.location}
          onClose={() => setLocationModal(null)}
          onSubmit={async (input) => {
            if (locationModal.location) {
              await data.updateLocation(locationModal.location.location_id, input);
            } else {
              await data.createLocation(input);
            }
            setLocationModal(null);
            setFeedback({ tone: "success", message: `Location ${input.building_name} saved.` });
          }}
        />
      ) : null}

      <ConfirmDialog
        open={canEdit && deleteTarget !== null}
        title={deleteTarget?.kind === "department" ? "Soft-delete this department?" : "Soft-delete this location?"}
        message={
          <div className="space-y-2">
            <p>
              <strong>
                {deleteTarget?.kind === "department"
                  ? deleteTarget.row.dept_name
                  : deleteTarget?.row.building_name}
              </strong>{" "}
              will disappear from pickers and reports. The row is retained. BMAMMS never hard-deletes.
            </p>
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Asset codes and historical records that reference this row remain intact.
            </p>
          </div>
        }
        confirmLabel="Soft-delete"
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
