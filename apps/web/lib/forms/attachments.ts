import { randomUUID } from "node:crypto";
import type { FormField } from "@formly/shared/types/form-schema";

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const MAX_BODY_BYTES = 16 * 1024 * 1024;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
export const attachmentTypes = new Set(["file_upload", "image_upload"]);

export async function readSubmission(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  const multipart = contentType.startsWith("multipart/form-data");
  const maxSize = multipart ? MAX_BODY_BYTES : MAX_JSON_BYTES;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxSize) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = Buffer.concat(chunks, size);
  if (!multipart) return { answers: JSON.parse(bytes.toString())?.answers, files: new Map<string, File>() };
  const data = await new Response(bytes, { headers: { "Content-Type": contentType } }).formData();
  const answers = JSON.parse(String(data.get("answers") ?? "{}"));
  const files = new Map<string, File>();
  for (const [fieldId, value] of data) {
    if (value instanceof File && fieldId.startsWith("attachment:")) files.set(fieldId.slice(11), value);
  }
  return { answers, files };
}

export function attachmentId(formField: FormField, file: File) {
  const maxBytes = Math.min(MAX_ATTACHMENT_BYTES, (formField.validation?.maxFileSizeMb ?? 5) * 1024 * 1024);
  const mime = file.type.toLowerCase();
  if (!file.size || file.size > maxBytes) return null;
  if (formField.type === "image_upload" && !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mime)) return null;
  const allowed = formField.validation?.allowedFileTypes?.map((value) => value.trim().toLowerCase()).filter(Boolean);
  if (allowed?.length && !allowed.some((value) =>
    value === mime || (value.endsWith("/*") && mime.startsWith(value.slice(0, -1))) ||
    (value.startsWith(".") && file.name.toLowerCase().endsWith(value))
  )) return null;
  return randomUUID();
}
