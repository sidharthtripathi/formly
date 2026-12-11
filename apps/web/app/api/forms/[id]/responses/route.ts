import { Prisma } from "@prisma/client";
import { cookies } from "next/headers";
import { auth } from "@/lib/auth";
import type { FormSchema, UploadedFileMeta } from "@formly/shared/types/form-schema";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";
import { formAvailability } from "@/lib/forms/public";
import { validateAnswers } from "@/lib/forms/validate";
import { verifyOtpVerificationToken } from "@/lib/otp";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Ctx) {
  const { id } = await params;
  const [rawBody, session, cookieJar] = await Promise.all([
    request.json().catch(() => null),
    auth(),
    cookies(),
  ]);

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return json({ error: "Invalid submission payload." }, 400);
  }

  const body = rawBody as { answers?: unknown; otpVerificationToken?: unknown };

  const submitted = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Form" WHERE id = ${id} FOR UPDATE`;
    const form = await tx.form.findUnique({
      where: { id },
      include: { owner: { select: { plan: true } } },
    });
    if (!form?.isPublished || form.status !== "published") {
      return json({ error: "Form not found or not open" }, 404);
    }

    let respondentId: string | null = null;
    let verifiedEmail: string | null = null;

    if (form.accessMode === "AUTHENTICATED") {
      respondentId = session?.user?.id ?? null;
      if (!respondentId) {
        return json({ error: "Sign in required" }, 401);
      }
    } else if (form.accessMode === "EMAIL_OTP") {
      const token = typeof body.otpVerificationToken === "string" ? body.otpVerificationToken : "";
      const verified = token ? verifyOtpVerificationToken(token, id) : null;
      if (!verified) {
        return json({ error: "Email verification required before submitting" }, 401);
      }
      verifiedEmail = verified.email;
    }

    const schema = form.schema as unknown as FormSchema;
    if (formAvailability(form, schema.settings) !== "published") {
      return json({ error: "This form is not accepting responses." }, 409);
    }

    const maxFileSizeMb = form.owner.plan === "PRO" ? 25 : 5;
    const fields = schema.fields ?? [];
    const result = validateAnswers({ ...schema, fields }, body.answers, { maxFileSizeMb });
    if ("error" in result) {
      return json({ error: result.error }, 400);
    }

    const cookieName = `formly_submitted_${id}`;
    const oneResponse = schema.settings?.allowMultipleSubmissions === false;
    if (oneResponse) {
      let alreadySubmitted = false;
      if (respondentId) {
        alreadySubmitted = Boolean(await tx.response.findFirst({ where: { formId: id, respondentId } }));
      } else if (verifiedEmail) {
        alreadySubmitted = Boolean(await tx.response.findFirst({ where: { formId: id, verifiedEmail } }));
      } else {
        alreadySubmitted = cookieJar.has(cookieName);
      }
      if (alreadySubmitted) {
        return json({ error: "You already responded to this form" }, 409);
      }
    }

    const attachmentFields = fields.filter(
      (f) => f.type === "file_upload" || f.type === "image_upload"
    );
    const attachments: Array<{
      fieldId: string;
      storageKey: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
    }> = [];

    for (const field of attachmentFields) {
      const val = result.answers[field.id] as UploadedFileMeta | undefined;
      if (val && typeof val === "object" && typeof val.storageKey === "string") {
        if (!val.storageKey.startsWith(`forms/${id}/`)) {
          return json({ error: `Invalid upload key for ${field.label}` }, 400);
        }
        attachments.push({
          fieldId: field.id,
          storageKey: val.storageKey,
          fileName: val.fileName,
          mimeType: val.mimeType,
          sizeBytes: val.sizeBytes,
        });
      }
    }

    const response = await tx.response.create({
      data: {
        formId: id,
        answers: result.answers as Prisma.InputJsonObject,
        respondentId,
        verifiedEmail,
        ...(attachments.length ? { attachments: { create: attachments } } : {}),
      },
      select: { id: true, submittedAt: true },
    });

    const resultResponse = json({ data: response }, 201);
    if (form.accessMode === "ANONYMOUS" && oneResponse) {
      resultResponse.cookies.set(cookieName, "1", {
        httpOnly: true,
        sameSite: "lax",
        secure: new URL(request.url).protocol === "https:",
        path: `/api/forms/${id}/responses`,
        maxAge: 60 * 60 * 24 * 365,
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
      include: {
        attachments: {
          select: {
            id: true,
            responseId: true,
            fieldId: true,
            storageKey: true,
            fileName: true,
            mimeType: true,
            sizeBytes: true,
          },
        },
      },
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      take: limit,
      skip: (page - 1) * limit,
    }),
    prisma.response.count({ where: { formId: id } }),
  ]);
  return json({ data: responses, page, limit, total });
}
