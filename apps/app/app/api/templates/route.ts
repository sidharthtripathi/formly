import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { parseFormSchema } from "@/lib/forms/validate";

export async function GET() {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const templates = await prisma.template.findMany({
    where: { ownerId: user.id },
    orderBy: { createdAt: "desc" },
  });
  return json({ data: templates });
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (!title) return json({ error: "Title is required" }, 400);
  const parsed = parseFormSchema(body?.schema ?? { title, fields: [] });
  if (!parsed.success) return json({ error: "Invalid form schema" }, 400);

  const template = await prisma.template.create({
    data: {
      ownerId: user.id,
      title,
      description: typeof body?.description === "string" ? body.description : null,
      schema: parsed.data as Prisma.InputJsonObject,
      isPublic: Boolean(body?.isPublic),
      sourceFormId: typeof body?.sourceFormId === "string" ? body.sourceFormId : null,
    },
  });
  return json({ data: template }, 201);
}
