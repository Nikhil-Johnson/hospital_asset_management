import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";

export function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center bg-slate-100 px-4">
      <Card className="w-full max-w-md">
        <CardBody className="flex flex-col items-center gap-3 py-10 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-slate-100 text-slate-500">
            <Compass className="size-6" aria-hidden="true" />
          </span>
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">404</p>
          <h1 className="text-lg font-semibold text-slate-900">That page does not exist</h1>
          <p className="max-w-xs text-sm text-slate-500">
            The route is not registered in the BMAMMS shell. Use the top navigation, or return to the dashboard.
          </p>
          <Link
            to="/dashboard"
            className="mt-2 rounded-lg bg-clinical-700 px-4 py-2 text-sm font-semibold text-white hover:bg-clinical-800"
          >
            Go to dashboard
          </Link>
        </CardBody>
      </Card>
    </div>
  );
}
