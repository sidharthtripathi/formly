import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return json({ error: "Sign in required" }, 401);
  const { id } = await params;
  const attachment = await prisma.responseAttachment.findUnique({
    where: { id }, select: { response: { select: { formId: true } } },
  });
  const access = attachment ? await loadFormAccess(user.id, attachment.response.formId) : null;
  if (!access?.role) return json({ error: "File not found" }, 404);
  const file = await prisma.responseAttachment.findUnique({ where: { id } });
  if (!file) return json({ error: "File not found" }, 404);

  const filename = encodeURIComponent(file.name.toWellFormed()).replace(/['()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16)}`
  );
  return new Response(new Uint8Array(file.content), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${filename}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
    },
  });
}
