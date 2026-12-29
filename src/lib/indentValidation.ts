import { limits, numericError } from "@/lib/numbers";
import { MAX_DOCUMENT_BYTES } from "@/lib/storage";

export function indentErrors(input: {
  catalog_id: string;
  quantity: string | number;
  approx_cost: string | number;
  justification: string;
  file: File | null;
}) {
  const length = input.justification?.trim().length ?? 0;
  const file = input.file;
  return {
    catalog: input.catalog_id?.trim() ? "" : "Select a catalogue item.",
    quantity: numericError(String(input.quantity), limits.indent, true),
    cost: numericError(String(input.approx_cost), limits.amount, true),
    justification: length >= 10 && length <= 1000 ? "" : "Enter 10 to 1,000 characters excluding surrounding spaces.",
    file: !file ? "Attach a supporting PDF."
      : !/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf") || !file.size
        ? "Choose a non-empty PDF file."
        : file.size > MAX_DOCUMENT_BYTES ? "The PDF must be 50 MB or smaller." : "",
  };
}

export class InvalidIndentPdf extends Error {}
