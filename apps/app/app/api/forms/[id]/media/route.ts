import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db-server";
import { loadFormAccess } from "@/lib/forms/access";
import { fieldMediaStorageKey, getMediaExtension } from "@/lib/forms/field-media";
import { currentUser, json } from "@/lib/http";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return json({ error: "Sign in to add media." }, 401);
  const { id: formId } = await params;
  const { form, role } = await loadFormAccess(user.id, formId);
  if (!form || !role || role === "viewer") return json({ error: "Form not found." }, 404);

  const maxMb = (await prisma.user.findUnique({ where: { id: form.ownerId }, select: { plan: true } }))?.plan === "PRO" ? 25 : 5;
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return json({ error: "Choose a media file to upload." }, 400);
  const extension = getMediaExtension(file.type);
  if (!extension) return json({ error: "Choose a supported image, GIF, video, or audio file." }, 415);
  if (!file.size || file.size > maxMb * 1024 * 1024) {
    return json({ error: `Choose a file up to ${maxMb} MB.` }, 400);
  }

  const id = `${randomUUID()}.${extension}`;
  await prisma.localUpload.create({
    data: { storageKey: fieldMediaStorageKey(formId, id), formId, content: Buffer.from(await file.arrayBuffer()) },
  });
  return json({ data: { id, fileName: file.name.slice(0, 180) } }, 201);
}
