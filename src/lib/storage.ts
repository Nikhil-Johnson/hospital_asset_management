import { supabase } from "@/lib/supabase";
import { sanitizeFileName } from "@/lib/format";

/**
 * Private document bucket from AGENTS.md §6. The first path segment must be the
 * hospital UUID or Storage RLS rejects the write.
 */
export const DOCUMENT_BUCKET = "bmamms-documents";
export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;

export const ALLOWED_DOCUMENT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type UploadFolder =
  | "indents"
  | "purchase_orders"
  | "calibration_records"
  | "decommissioning_records"
  | "pm_reports"
  | "calibrations"
  | "condemnations"
  | "gate_passes";

export type UploadResult = {
  /** Path stored in the database column (never a signed URL). */
  path: string;
  fileName: string;
};

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function resolveContentType(file: File): string | null {
  if ((ALLOWED_DOCUMENT_TYPES as readonly string[]).includes(file.type)) return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (!extension) return null;
  return MIME_BY_EXTENSION[extension] ?? null;
}

function assertFile(file: File) {
  if (file.size > MAX_DOCUMENT_BYTES) {
    throw new Error("File is larger than 50 MB. Compress it or upload a smaller document.");
  }
  if (!resolveContentType(file)) {
    throw new Error("Unsupported file type. Use PDF, JPEG, PNG or WebP.");
  }
}

/**
 * Uploads to `bmamms-documents/{hospital_id}/{folder}/{timestamp}-{name}`.
 * Storage policies check the first segment against app_current_hospital_id().
 */
export async function uploadHospitalDocument({
  hospitalId,
  folder,
  file,
  nameHint,
}: {
  hospitalId: string;
  folder: UploadFolder;
  file: File;
  nameHint?: string;
}): Promise<UploadResult> {
  assertFile(file);

  const safeName = sanitizeFileName(nameHint ? `${nameHint}-${file.name}` : file.name);
  const path = `${hospitalId}/${folder}/${Date.now()}-${safeName}`;
  const contentType = resolveContentType(file) ?? "application/octet-stream";

  const { error } = await supabase.storage.from(DOCUMENT_BUCKET).upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType,
  });

  if (error) {
    if (error.message.toLowerCase().includes("row-level security")) {
      throw new Error(
        `Storage rejected the upload. Confirm the path starts with your hospital id (${hospitalId}).`,
      );
    }
    throw new Error(`Upload failed: ${error.message}`);
  }

  return { path, fileName: safeName };
}

/** Creates a short-lived signed URL for a private document. */
export async function getSignedDocumentUrl(path: string, expiresInSeconds = 3600): Promise<string> {
  if (/^https?:\/\//i.test(path)) return path;

  const { data, error } = await supabase.storage
    .from(DOCUMENT_BUCKET)
    .createSignedUrl(path, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? "Could not create a signed URL for this document.");
  }
  return data.signedUrl;
}

/**
 * Opens a private document in a new tab. The window is opened synchronously so
 * popup blockers treat it as part of the click, then navigated after signing.
 */
export async function openDocument(path: string): Promise<void> {
  const win = window.open("about:blank", "_blank");
  if (win) win.opener = null;
  try {
    const url = await getSignedDocumentUrl(path);
    if (win) {
      win.location.href = url;
    } else {
      window.location.assign(url);
    }
  } catch (cause) {
    win?.close();
    throw cause;
  }
}
