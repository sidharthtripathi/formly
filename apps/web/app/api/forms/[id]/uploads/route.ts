import { randomUUID } from "node:crypto";
import type { FormSchema } from "@formly/shared/types/form-schema";
import { prisma } from "@/lib/db-server";
import { auth } from "@/lib/auth";
import { json } from "@/lib/http";
import { hasR2Config, uploadToR2 } from "@/lib/storage/r2";

const FREE_MAX_BYTES = 5 * 1024 * 1024;
const PRO_MAX_BYTES = 25 * 1024 * 1024;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: formId } = await params;

  const form = await prisma.form.findUnique({
    where: { id: formId },
    include: { owner: { select: { plan: true } } },
  });

  if (!form?.isPublished || form.status !== "published") {
    return json({ error: "Form not found or not accepting responses" }, 404);
  }

  if (form.accessMode === "AUTHENTICATED") {
    const session = await auth();
    if (!session?.user?.id) {
      return json({ error: "Sign in required to upload files to this form" }, 401);
    }
  }

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return json({ error: "Expected multipart form data" }, 400);
  }

  const file = formData.get("file");
  const fieldId = formData.get("fieldId");

  if (!(file instanceof File) || typeof fieldId !== "string" || !fieldId) {
    return json({ error: "Both file and fieldId are required" }, 400);
  }

  const schema = form.schema as unknown as FormSchema;
  const field = (schema.fields ?? []).find(
    (f) => f.id === fieldId && (f.type === "file_upload" || f.type === "image_upload")
  );
  if (!field) {
    return json({ error: "Upload field not found on this form" }, 404);
  }

  const tierLimit = form.owner.plan === "PRO" ? PRO_MAX_BYTES : FREE_MAX_BYTES;
  const fieldLimit = field.validation?.maxFileSizeMb
    ? field.validation.maxFileSizeMb * 1024 * 1024
    : tierLimit;
  const maxBytes = Math.min(tierLimit, fieldLimit);

  if (file.size <= 0 || file.size > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return json({ error: `File size must be under ${maxMb} MB` }, 400);
  }

  const mimeType = file.type || "application/octet-stream";
  const allowed = field.validation?.allowedFileTypes;
  if (allowed && allowed.length > 0) {
    const isAllowed = allowed.some((pattern) =>
      pattern.endsWith("/*") ? mimeType.startsWith(pattern.slice(0, -1)) : mimeType === pattern
    );
    if (!isAllowed) {
      return json({ error: "This file type is not allowed for this field" }, 400);
    }
  } else if (field.type === "image_upload" && !mimeType.startsWith("image/")) {
    return json({ error: "Please upload an image file" }, 400);
  }

  const safeName = file.name.replace(/[^\w.-]+/g, "_").slice(0, 120) || "upload";
  const storageKey = `forms/${formId}/${randomUUID()}-${safeName}`;
  const body = Buffer.from(await file.arrayBuffer());

  if (hasR2Config()) {
    await uploadToR2({ storageKey, body, contentType: mimeType });
  } else {
    await prisma.localUpload.create({ data: { storageKey, formId, content: body } });
  }

  return json(
    {
      data: {
        storageKey,
        fileName: file.name.slice(0, 180),
        mimeType,
        sizeBytes: file.size,
      },
    },
    201
  );
}
