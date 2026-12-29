import { formatCount } from "@/lib/display";
import { TextField } from "@/components/ui/TextField";
import { DatePicker } from "@/components/ui/DatePicker";
import { useMemo, useState, type FormEvent } from "react";
import { CalendarCheck, Info } from "lucide-react";
import { Banner } from "@/components/ui/Feedback";
import { Button, Field, FormGrid, FormSection, inputClass, textareaClass } from "@/components/ui/Form";
import { Modal } from "@/components/ui/Modal";
import { friendlyError } from "@/lib/errors";
import { formatDate, todayIso } from "@/lib/format";
import { uploadHospitalDocument } from "@/lib/storage";
import type { PmChecklistItem, PmScheduleWithRefs } from "@/hooks/usePmData";

const CHECKLIST_ITEMS = [
  "Visual inspection & cleanliness",
  "Electrical safety / earthing check",
  "Functional performance test",
  "Calibration / accuracy verification",
  "Accessories, cables & consumables",
  "Alarms, interlocks & safety labels",
];

export type CompletePmFormInput = {
  performedAt: string;
  checklist: PmChecklistItem[];
  remarks: string | null;
  reportPath: string | null;
  faultDetected: boolean;
  faultDescription: string;
};

export function CompletePmModal({
  hospitalId,
  schedule,
  onClose,
  onSubmit,
}: {
  hospitalId: string;
  schedule: PmScheduleWithRefs;
  onClose: () => void;
  onSubmit: (input: CompletePmFormInput) => Promise<void>;
}) {
  const [performedDate, setPerformedDate] = useState(todayIso());
  const [checks, setChecks] = useState<Record<string, boolean>>(
    Object.fromEntries(CHECKLIST_ITEMS.map((item) => [item, true])),
  );
  const [remarks, setRemarks] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [faultDetected, setFaultDetected] = useState(false);
  const [faultDescription, setFaultDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const failedItems = useMemo(
    () => CHECKLIST_ITEMS.filter((item) => checks[item] === false),
    [checks],
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!performedDate) {
      setError("Enter the PM completion date.");
      return;
    }
    if (faultDetected && faultDescription.trim().length < 5) {
      setError("Describe the fault in at least 5 characters. A service call will be created from it.");
      return;
    }

    setSaving(true);
    try {
      let reportPath: string | null = null;
      if (file) {
        const uploaded = await uploadHospitalDocument({
          hospitalId,
          folder: "pm_reports",
          file,
          nameHint: schedule.asset?.permanent_asset_code ?? schedule.schedule_id,
        });
        reportPath = uploaded.path;
      }

      await onSubmit({
        performedAt: new Date(`${performedDate}T12:00:00`).toISOString(),
        checklist: CHECKLIST_ITEMS.map((label) => ({ label, passed: checks[label] !== false })),
        remarks: remarks.trim() || null,
        reportPath,
        faultDetected,
        faultDescription: faultDescription.trim(),
      });
      onClose();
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
      title="Complete preventive maintenance"
      description={`${schedule.asset?.permanent_asset_code ?? "Asset"} · scheduled ${formatDate(schedule.scheduled_date)}`}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="complete-pm-form"
            loading={saving}
            icon={<CalendarCheck className="size-4" aria-hidden="true" />}
          >
            {faultDetected ? "Record PM & open service call" : "Record PM completion"}
          </Button>
        </>
      }
    >
      <form id="complete-pm-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}

        <FormSection title="Visit details">
          <FormGrid>
            <Field label="Completion date" required htmlFor="pm-date">
              <DatePicker
                id="pm-date"
                value={performedDate}
                max={todayIso()}
                onChange={(date) => setPerformedDate(date)}
                required
              />
            </Field>
            <Field label="PM report (PDF / image)" htmlFor="pm-report" hint="Optional. Stored privately for your hospital.">
              <input
                id="pm-report"
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                className={inputClass}
              />
            </Field>
          </FormGrid>
        </FormSection>

        <FormSection title="Checklist" description="Toggle pass / fail for each item. Failed items are recorded in the checklist summary.">
          <div className="space-y-2">
            {CHECKLIST_ITEMS.map((item) => {
              const passed = checks[item] !== false;
              return (
                <div
                  key={item}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                >
                  <span className="text-sm text-slate-700">{item}</span>
                  <div className="inline-flex overflow-hidden rounded-lg border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setChecks((prev) => ({ ...prev, [item]: true }))}
                      className={`px-2.5 py-1 text-[11px] font-semibold ${
                        passed ? "bg-emerald-600 text-white" : "bg-white text-slate-500 hover:bg-slate-50"
                      }`}
                    >
                      Pass
                    </button>
                    <button
                      type="button"
                      onClick={() => setChecks((prev) => ({ ...prev, [item]: false }))}
                      className={`px-2.5 py-1 text-[11px] font-semibold ${
                        !passed ? "bg-rose-600 text-white" : "bg-white text-slate-500 hover:bg-slate-50"
                      }`}
                    >
                      Fail
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {failedItems.length > 0 ? (
            <p className="text-[11px] font-medium text-amber-700">{formatCount(failedItems.length, "item")} marked as failed.</p>
          ) : null}
        </FormSection>

        <FormSection title="Notes & fault escalation">
          <Field label="PM remarks" htmlFor="pm-remarks">
            <TextField rule="note" multiline
              id="pm-remarks"
              value={remarks}
              onValueChange={(draft) => setRemarks(draft)}
              className={textareaClass}
              placeholder="Observations, parts replaced, next-visit advice…"
            />
          </Field>
          <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <input
              type="checkbox"
              checked={faultDetected}
              onChange={(event) => setFaultDetected(event.target.checked)}
              className="mt-0.5 size-4 rounded border-amber-300 text-amber-600"
            />
            <span>
              <strong>Fault detected during PM.</strong> Selecting this creates a linked Open breakdown ticket, marks this schedule
              Escalated to Breakdown and sets the asset to Under Maintenance.
            </span>
          </label>
          {faultDetected ? (
            <Field label="Fault description" required htmlFor="pm-fault">
              <TextField rule="description" multiline
                id="pm-fault"
                value={faultDescription}
                onValueChange={(draft) => setFaultDescription(draft)}
                className={textareaClass}
                placeholder="What failed, symptoms, immediate risk…"
                required
              />
            </Field>
          ) : null}
          <div className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
            <Info className="mt-0.5 size-3.5 shrink-0 text-clinical-600" aria-hidden="true" />
            <span>
              The PM log records the checklist, report location and completion time.
            </span>
          </div>
        </FormSection>
      </form>
    </Modal>
  );
}
