import { useState } from "react";
import { Download, FileText } from "lucide-react";
import { openDocument } from "@/lib/storage";
import { friendlyError } from "@/lib/errors";

/**
 * Opens a private {hospital_id}/... document via a fresh signed URL. Used by
 * indents, purchase orders and any later module that stores a bucket path.
 */
export function DocumentLink({
  path,
  label = "View PDF",
  className = "",
}: {
  path: string | null | undefined;
  label?: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!path) {
    return <span className="text-[11px] italic text-slate-400">No document</span>;
  }

  return (
    <span className="inline-flex flex-col items-start">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await openDocument(path);
          } catch (cause) {
            setError(friendlyError(cause));
          } finally {
            setBusy(false);
          }
        }}
        className={`inline-flex items-center gap-1 text-xs font-semibold text-clinical-700 underline-offset-2 hover:underline disabled:opacity-60 ${className}`}
      >
        {busy ? <FileText className="size-3.5 animate-pulse" aria-hidden="true" /> : <Download className="size-3.5" aria-hidden="true" />}
        {busy ? "Signing…" : label}
      </button>
      {error ? <span className="mt-0.5 text-[10px] text-rose-600">{error}</span> : null}
    </span>
  );
}
