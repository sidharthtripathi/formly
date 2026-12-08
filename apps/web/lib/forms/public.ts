import type { FormSchema } from "@formly/shared/types/form-schema";
import { prisma } from "@/lib/db-server";

export function formAvailability(
  form: { status: string },
  settings?: Pick<FormSchema["settings"], "opensAt" | "closesAt">,
  now = Date.now()
) {
  if (form.status === "closed" || (settings?.closesAt && Date.parse(settings.closesAt) <= now)) return "closed";
  if (settings?.opensAt && Date.parse(settings.opensAt) > now) return "scheduled";
  return form.status;
}

export async function loadPublishedForm(slug: string) {
  const form = await prisma.form.findUnique({
    where: { publicSlug: slug },
    select: {
      id: true, title: true, description: true, schema: true,
      status: true, isPublished: true, isAnonymous: true, publicSlug: true,
    },
  });
  if (!form?.isPublished || form.status === "draft") return null;
  const schema = form.schema as unknown as FormSchema;
  return {
    ...form,
    status: formAvailability(form, schema.settings),
    schema: {
      ...schema,
      fields: (schema.fields ?? []).map((field, index) => ({
        ...field, pageIndex: field.pageIndex ?? 0, order: field.order ?? index,
      })),
      pages: schema.pages ?? [],
    },
  };
}
