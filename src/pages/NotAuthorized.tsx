import { Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { ROLE_LABELS } from "@/config/navigation";
import type { UserRole } from "@/types/bmamms";

export function NotAuthorized({ role }: { role: UserRole | null }) {
  return (
    <div className="mx-auto max-w-xl py-10">
      <Card>
        <CardBody className="flex flex-col items-center gap-3 py-10 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="size-6" aria-hidden="true" />
          </span>
          <h1 className="text-lg font-semibold text-slate-900">Not authorised for this module</h1>
          <p className="max-w-sm text-sm text-slate-500">
            {role
              ? `The ${ROLE_LABELS[role]} role does not have access to this section.`
              : "Your account has no role assigned yet."}{" "}
            RLS still enforces hospital scope; this page is the UI gate defined in{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">src/config/navigation.ts</code>.
          </p>
          <Link
            to="/dashboard"
            className="mt-2 rounded-lg bg-clinical-700 px-4 py-2 text-sm font-semibold text-white hover:bg-clinical-800"
          >
            Back to dashboard
          </Link>
        </CardBody>
      </Card>
    </div>
  );
}
