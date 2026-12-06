import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";
import { validateAnswers } from "@/lib/forms/validate";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Ctx) {
  const { id } = await params;
  const form = await prisma.form.findUnique({ where: { id } });
  if (!form || !form.isPublished || form.status !== "published") {
    return json({ error: "Form not found or not open" }, 404);
  }

  const body = await request.json().catch(() => null);
  const schema = form.schema as { fields?: Array<{ id: string; label: string; required?: boolean }> };
  const problem = validateAnswers(schema, body?.answers);
  if (problem) return json({ error: problem }, 400);

  const sessionUser = await currentUser();
  const response = await prisma.response.create({
    data: {
      formId: id,
      answers: body.answers,
      metadata: body?.metadata && typeof body.metadata === "object" ? body.metadata : {},
      respondentId: sessionUser?.id ?? null,
    },
  });
  return json({ data: response }, 201);
}

export async function GET(request: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { id } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);

  const page = Math.max(1, Number(new URL(request.url).searchParams.get("page")) || 1);
  const limit = 20;
  const responses = await prisma.response.findMany({
    where: { formId: id },
    orderBy: { submittedAt: "desc" },
    take: limit,
    skip: (page - 1) * limit,
  });
  return json({ data: responses, page, limit });
}
