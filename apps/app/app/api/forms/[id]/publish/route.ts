import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";
import { parseFormSchema, validatePublishingFields } from "@/lib/forms/validate";
import { slugify } from "@formly/shared/utils";

const publishOptions = z.object({
  slug: z.string().trim().toLowerCase().min(1).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
  accessMode: z.enum(["ANONYMOUS", "EMAIL_OTP", "AUTHENTICATED"]).optional(),
  allowMultiple: z.boolean().optional(),
  acknowledgeEmptyChoices: z.boolean().optional(),
  acknowledgeIncompleteFields: z.boolean().optional(),
  schema: z.unknown().optional(),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { id } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form) return json({ error: "Form not found" }, 404);
  if (role !== "owner" && role !== "admin") return json({ error: "Forbidden" }, 403);

  const raw = await request.text();
  let options: unknown = {};
  try {
    if (raw) options = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid publishing settings" }, 400);
  }
  const parsed = publishOptions.safeParse(options);
  if (!parsed.success) return json({ error: "Use a link with letters, numbers, and hyphens" }, 400);
  const { slug, accessMode, allowMultiple, schema } = parsed.data;
  const formSchema = parseFormSchema(schema ?? form.schema);
  if (!formSchema.success) return json({ error: "Invalid form schema" }, 400);
  if (!parsed.data.acknowledgeIncompleteFields) {
    const fieldError = validatePublishingFields(formSchema.data.fields, parsed.data.acknowledgeEmptyChoices);
    if (fieldError) return json({ error: fieldError }, 400);
  }
  const { opensAt, closesAt } = formSchema.data.settings ?? {};
  if (opensAt && closesAt && opensAt >= closesAt) return json({ error: "The closing time must be after the opening time." }, 400);
  const publicSlug = slug ?? form.publicSlug ??
    `${slugify(formSchema.data.title).slice(0, 75).replace(/-$/, "") || "form"}-${randomUUID().slice(0, 8)}`;
  try {
    const published = await prisma.form.update({
      where: { id },
      data: {
        title: formSchema.data.title,
        description: formSchema.data.description ?? null,
        schema: {
          ...formSchema.data,
          settings: {
            ...formSchema.data.settings,
            allowMultipleSubmissions: allowMultiple ?? formSchema.data.settings?.allowMultipleSubmissions ?? true,
          },
        } as Prisma.InputJsonObject,
        accessMode: accessMode ?? form.accessMode,
        isPublished: true,
        status: "published",
        publicSlug,
      },
    });
    return json({ data: { ...published, role } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return json({ error: "That public link is already in use" }, 409);
    }
    throw error;
  }
}
