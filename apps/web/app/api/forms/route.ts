import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { parseFormSchema } from "@/lib/forms/validate";

export async function GET() {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);

  const forms = await prisma.form.findMany({
    where: {
      OR: [{ ownerId: user.id }, { collaborators: { some: { userId: user.id } } }],
    },
    orderBy: { updatedAt: "desc" },
  });
  return json({ data: forms });
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);

  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (!title) return json({ error: "Title is required" }, 400);

  let schema = body?.schema ?? {
    title,
    description: body?.description,
    pages: [{ id: "page-1", index: 0 }],
    fields: [],
    settings: { showProgressBar: true, allowMultipleSubmissions: true, successMessage: "Thanks" },
    version: 1,
  };
  if (body?.schema) {
    const parsed = parseFormSchema(body.schema);
    if (!parsed.success) return json({ error: "Invalid form schema" }, 400);
    schema = parsed.data;
  }

  const form = await prisma.form.create({
    data: {
      ownerId: user.id,
      title,
      description: typeof body?.description === "string" ? body.description : null,
      schema,
    },
  });
  return json({ data: form }, 201);
}
