import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { id } = await params;
  const template = await prisma.template.findUnique({ where: { id } });
  if (!template) return json({ error: "Template not found" }, 404);
  if (template.ownerId !== user.id && !template.isPublic) return json({ error: "Forbidden" }, 403);

  const form = await prisma.form.create({
    data: {
      ownerId: user.id,
      title: template.title,
      description: template.description,
      schema: template.schema ?? {},
    },
  });
  return json({ data: form }, 201);
}
