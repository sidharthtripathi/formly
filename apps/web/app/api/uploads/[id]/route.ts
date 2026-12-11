import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";
import { attachmentDownloadFields, downloadAttachment } from "@/lib/storage/download";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return json({ error: "Sign in required" }, 401);
  const { id } = await params;
  const attachment = await prisma.responseAttachment.findUnique({
    where: { id },
    select: { ...attachmentDownloadFields, response: { select: { formId: true } } },
  });
  const access = attachment ? await loadFormAccess(user.id, attachment.response.formId) : null;
  if (!attachment || !access?.role) return json({ error: "File not found" }, 404);

  return downloadAttachment(attachment);
}
