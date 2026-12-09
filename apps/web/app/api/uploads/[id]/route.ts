import { NextResponse } from "next/server";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";
import { getR2SignedDownloadUrl } from "@/lib/storage/r2";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return json({ error: "Sign in required" }, 401);
  const { id } = await params;
  const attachment = await prisma.responseAttachment.findUnique({
    where: { id },
    select: { storageKey: true, response: { select: { formId: true } } },
  });
  const access = attachment ? await loadFormAccess(user.id, attachment.response.formId) : null;
  if (!attachment || !access?.role) return json({ error: "File not found" }, 404);

  const signedUrl = await getR2SignedDownloadUrl(attachment.storageKey, 300);
  return NextResponse.redirect(signedUrl);
}
