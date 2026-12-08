import { Prisma } from "@prisma/client";
import { cookies } from "next/headers";
import { auth } from "@/lib/auth";
import type { FormSchema } from "@formly/shared/types/form-schema";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";
import { attachmentId, attachmentTypes, readSubmission } from "@/lib/forms/attachments";
import { formAvailability } from "@/lib/forms/public";
import { validateAnswers } from "@/lib/forms/validate";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Ctx) {
  const { id } = await params;
  const [body, session, cookieJar] = await Promise.all([readSubmission(request).catch(() => null), auth(), cookies()]);
  if (!body) return json({ error: "This submission could not be read or exceeds 16 MB." }, 400);
  const submitted = await prisma.$transaction(async (tx) => {
    // Keep submissions and the form's publication settings consistent.
    await tx.$queryRaw`SELECT id FROM "Form" WHERE id = ${id} FOR UPDATE`;
    const form = await tx.form.findUnique({ where: { id } });
    if (!form?.isPublished || form.status !== "published") {
      return json({ error: "Form not found or not open" }, 404);
    }

    const respondentId = form.isAnonymous ? null : session?.user?.id;
    if (!form.isAnonymous && !respondentId) {
      return json({ error: "Sign in required" }, 401);
    }
    const schema = form.schema as unknown as FormSchema;
    if (formAvailability(form, schema.settings) !== "published") return json({ error: "This form is not accepting responses." }, 409);
    const fields = schema.fields ?? [];
    if (!body.answers || typeof body.answers !== "object" || Array.isArray(body.answers)) {
      return json({ error: "Answers must be an object." }, 400);
    }
    const answers = { ...body.answers } as Record<string, unknown>;
    const attachments: Array<{ id: string; name: string; fieldId: string; file: File }> = [];
    for (const field of fields.filter((entry) => attachmentTypes.has(entry.type))) {
      delete answers[field.id];
      const file = body.files.get(field.id);
      if (!file) continue;
      const id = attachmentId(field, file);
      if (!id) return json({ error: `The file for ${field.label} is too large or has an unsupported format.` }, 400);
      answers[field.id] = `/api/uploads/${id}`;
      attachments.push({ id, fieldId: field.id, file, name: file.name.slice(0, 180) });
    }
    const result = validateAnswers({ ...schema, fields }, answers);
    if ("error" in result) return json({ error: result.error }, 400);

    const cookieName = `formly_submitted_${id}`;
    const oneResponse = schema.settings?.allowMultipleSubmissions === false;
    if (oneResponse) {
      const alreadySubmitted = respondentId
        ? await tx.response.findFirst({ where: { formId: id, respondentId } })
        : cookieJar.has(cookieName);
      if (alreadySubmitted) return json({ error: "You already responded to this form" }, 409);
    }

    const files = await Promise.all(attachments
      .filter((item) => Object.hasOwn(result.answers, item.fieldId))
      .map(async ({ id, name, file }) => ({ id, name, content: Buffer.from(await file.arrayBuffer()) })));
    const response = await tx.response.create({
      data: {
        formId: id,
        answers: result.answers as Prisma.InputJsonObject,
        respondentId: respondentId ?? null,
        ...(files.length ? { attachments: { create: files } } : {}),
      },
      select: { id: true, submittedAt: true },
    });
    const resultResponse = json({ data: response }, 201);
    if (form.isAnonymous && oneResponse) {
      resultResponse.cookies.set(cookieName, "1", {
        httpOnly: true, sameSite: "lax", secure: new URL(request.url).protocol === "https:",
        path: `/api/forms/${id}/responses`, maxAge: 60 * 60 * 24 * 365,
      });
    }
    return resultResponse;
  });
  return submitted;
}

export async function GET(request: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { id } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);

  const requestedPage = Number(new URL(request.url).searchParams.get("page"));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100000 ? requestedPage : 1;
  const limit = 20;
  const [responses, total] = await prisma.$transaction([
    prisma.response.findMany({
      where: { formId: id },
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      take: limit,
      skip: (page - 1) * limit,
    }),
    prisma.response.count({ where: { formId: id } }),
  ]);
  return json({ data: responses, page, limit, total });
}
