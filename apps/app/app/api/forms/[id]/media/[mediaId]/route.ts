import { cookies } from "next/headers";
import type { FormSchema } from "@formly/shared/types/form-schema";
import { isFieldIncomplete } from "@formly/shared/utils";
import { prisma } from "@/lib/db-server";
import { fieldMediaCookie, fieldMediaStorageKey, getFieldMediaItems, getFieldMediaMime } from "@/lib/forms/field-media";
import { formAvailability } from "@/lib/forms/public";
import { getPageHeading } from "@/lib/forms/page-header";
import { auth } from "@/lib/auth";
import { verifyOtpVerificationToken } from "@/lib/otp";

type Context = { params: Promise<{ id: string; mediaId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { id: formId, mediaId } = await params;
  const contentType = getFieldMediaMime(mediaId);
  if (!contentType) return new Response(null, { status: 404 });

  const form = await prisma.form.findUnique({
    where: { id: formId },
    select: { ownerId: true, collaborators: { select: { userId: true } }, schema: true, accessMode: true, isPublished: true, status: true },
  });
  if (!form) return new Response(null, { status: 404 });
  const schema = form.schema as unknown as FormSchema;
  const isReferenced = schema.fields?.some((field) => getFieldMediaItems(field.media).some((media) => media.id === mediaId) && !isFieldIncomplete(field)) ||
    schema.pages?.some((page) => getPageHeading(page).banner?.id === mediaId);
  const isPublic = form.isPublished && formAvailability(form, schema.settings) === "published" && isReferenced;

  if (!isPublic || form.accessMode !== "ANONYMOUS") {
    const userId = (await auth())?.user?.id;
    const collaborator = userId && (form.ownerId === userId || form.collaborators.some((item) => item.userId === userId));
    if (!collaborator) {
      if (!isPublic) return new Response(null, { status: 404 });
      if (form.accessMode === "AUTHENTICATED" && !userId) return new Response(null, { status: 401 });
      if (form.accessMode === "EMAIL_OTP") {
        const token = (await cookies()).get(fieldMediaCookie(formId))?.value;
        if (!token || !verifyOtpVerificationToken(token, formId)) return new Response(null, { status: 401 });
      }
    }
  }

  const upload = await prisma.localUpload.findUnique({
    where: { storageKey: fieldMediaStorageKey(formId, mediaId), formId },
    select: { content: true },
  });
  if (!upload) return new Response(null, { status: 404 });

  const content = new Uint8Array(upload.content);
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Content-Type": contentType,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox",
  });
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, content.length - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), content.length - 1) : content.length - 1;
    if (!Number.isSafeInteger(start) || start > end || start >= content.length) {
      headers.set("Content-Range", `bytes */${content.length}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${content.length}`);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(content.subarray(start, end + 1), { status: 206, headers });
  }

  headers.set("Content-Length", String(content.length));
  return new Response(content, { headers });
}
