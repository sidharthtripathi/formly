import { z } from "zod";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };
const accessRole = z.enum(["viewer", "editor", "admin"]);
const change = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), email: z.string().trim().email().max(254), role: accessRole }),
  z.object({ action: z.literal("update"), userId: z.string().min(1), role: accessRole }),
  z.object({ action: z.literal("remove"), userId: z.string().min(1) }),
]);

async function authorizeOwner({ params }: Context) {
  const user = await currentUser();
  if (!user) return json({ error: "Sign in required" }, 401);
  const { id } = await params;
  const form = await prisma.form.findFirst({ where: { id, ownerId: user.id }, select: { id: true } });
  return form ? { formId: form.id, ownerId: user.id } : json({ error: "Only the form owner can manage collaborators." }, 403);
}

async function getCollaborators(formId: string) {
  const rows = await prisma.collaborator.findMany({
    where: { formId }, orderBy: { createdAt: "asc" },
    select: { role: true, user: { select: { id: true, name: true, email: true } } },
  });
  return json({ data: rows.map(({ user, role }) => ({ ...user, role })) });
}

export async function GET(_request: Request, context: Context) {
  const access = await authorizeOwner(context);
  return access instanceof Response ? access : getCollaborators(access.formId);
}

export async function POST(request: Request, context: Context) {
  const access = await authorizeOwner(context);
  if (access instanceof Response) return access;
  const input = change.safeParse(await request.json().catch(() => null));
  if (!input.success) return json({ error: "Enter a valid collaborator and role." }, 400);
  const { formId, ownerId } = access;
  const update = input.data;
  if (update.action === "add") {
    const user = await prisma.user.findFirst({ where: { email: { equals: update.email, mode: "insensitive" } }, select: { id: true } });
    if (!user || user.id === ownerId) return json({ error: "Enter the email of an existing Formly account other than the owner." }, 404);
    await prisma.collaborator.upsert({
      where: { formId_userId: { formId, userId: user.id } },
      create: { formId, userId: user.id, role: update.role },
      update: { role: update.role },
    });
  } else if (update.action === "update") {
    await prisma.collaborator.updateMany({ where: { formId, userId: update.userId }, data: { role: update.role } });
  } else {
    await prisma.collaborator.deleteMany({ where: { formId, userId: update.userId } });
  }
  return getCollaborators(formId);
}
