import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button, Field, inputClass, selectClass } from "@/components/ui/Form";
import { TextField } from "@/components/ui/TextField";
import { supabase } from "@/lib/supabase";
import { useHospitalScope } from "@/context/HospitalScopeContext";
import type { HospitalRow } from "@/types/bmamms";

export function HospitalModal({ hospital, close, saved }: {
  hospital?: HospitalRow;
  close: () => void;
  saved: (code: string) => void;
}) {
  const { hospitals, refreshHospitals } = useHospitalScope();
  const [name, setName] = useState(hospital?.name ?? "");
  const [code, setCode] = useState(hospital?.code ?? "");
  const [address, setAddress] = useState(hospital?.address ?? "");
  const [email, setEmail] = useState(hospital?.contact_email ?? "");
  const [city, setCity] = useState(hospital?.city ?? "");
  const [state, setState] = useState(hospital?.state ?? "Kerala");
  const [active, setActive] = useState(hospital?.is_active ?? true);
  const [starter, setStarter] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const duplicate = !hospital && hospitals.some(h => h.code.toUpperCase() === code.trim());
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || duplicate) return;
    setBusy(true);
    try {
      const result = hospital
        ? await supabase.from("hospitals").update({ name: name.trim(), address: address.trim(),
            contact_email: email.trim().toLowerCase(), city: city.trim() || null, state: state.trim() || null,
            is_active: active }).eq("hospital_id", hospital.hospital_id).select("hospital_id").single()
        : await supabase.rpc("onboard_hospital", { hospital_name: name.trim(), hospital_code: code.trim(),
            street_address: address.trim(), contact: email.trim(), city_name: city, state_name: state,
            active, starter_bme: starter });
      if (result.error) {
        setError(result.error.code === "23505" ? "That hospital code is already registered." : result.error.message);
        return;
      }
      await refreshHospitals();
      saved(code.trim());
    } finally { setBusy(false); }
  }
  return (
    <Modal open onClose={() => { if (!busy) close(); }} title={hospital ? "Edit hospital" : "Add hospital"}
      footer={<><Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button>
        <Button type="submit" form="hospital-editor" loading={busy} disabled={duplicate}>{hospital ? "Save changes" : "Add hospital"}</Button></>}>
      <form id="hospital-editor" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Hospital name" required htmlFor="college" className="sm:col-span-2">
          <TextField id="college" required rule="title" className={inputClass} value={name} onValueChange={setName} />
        </Field>
        <Field label="Hospital code" required htmlFor="college-code" hint="Permanent after creation." error={duplicate ? "Code already registered." : null}>
          <TextField id="college-code" rule="hospitalCode" required disabled={!!hospital} placeholder="GMCH-03" className={inputClass}
            value={code} onValueChange={value => setCode(value.toUpperCase())} />
        </Field>
        <Field label="Status" required htmlFor="college-active">
          <select id="college-active" className={selectClass} required value={active ? "active" : "inactive"} onChange={e => setActive(e.target.value === "active")}>
            <option value="active">Active</option><option value="inactive">Inactive</option>
          </select>
        </Field>
        <Field label="Address" required htmlFor="college-address" className="sm:col-span-2">
          <TextField id="college-address" rule="address" required multiline rows={2} className={inputClass} value={address} onValueChange={setAddress} />
        </Field>
        <Field label="City or district" htmlFor="college-city">
          <TextField id="college-city" rule="name" className={inputClass} value={city} onValueChange={setCity} />
        </Field>
        <Field label="State" htmlFor="college-state">
          <TextField id="college-state" rule="name" className={inputClass} value={state} onValueChange={setState} />
        </Field>
        <Field label="Contact email" required htmlFor="college-email" className="sm:col-span-2">
          <TextField id="college-email" rule="email" type="email" required className={inputClass} value={email} onValueChange={setEmail} />
        </Field>
        {!hospital && <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={starter} onChange={e => setStarter(e.target.checked)} className="accent-[#115E59]" />
          Create the Biomedical Engineering department
        </label>}
        {error && <p role="alert" className="text-sm text-red-800 sm:col-span-2">{error}</p>}
      </form>
    </Modal>
  );
}
