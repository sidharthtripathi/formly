import { NextResponse } from "next/server";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";
import { getR2SignedDownloadUrl } from "@/lib/storage/r2";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; attachmentId: string }> }
) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);

  const { id: formId, attachmentId } = await params;
  const { form, role } = await loadFormAccess(user.id, formId);
  if (!form || !role) {
    return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);
  }

  const attachment = await prisma.responseAttachment.findFirst({
    where: {
      id: attachmentId,
      response: { formId },
    },
  });

  if (!attachment) {
    return json({ error: "Attachment not found" }, 404);
  }

  const signedUrl = await getR2SignedDownloadUrl(attachment.storageKey, 300);
  return NextResponse.redirect(signedUrl);
}
