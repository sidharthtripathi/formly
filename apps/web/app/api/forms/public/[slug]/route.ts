import { prisma } from "@/lib/db-server";
import { json } from "@/lib/http";

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  const { slug } = await params;
  const form = await prisma.form.findUnique({ where: { publicSlug: slug } });
  if (!form || !form.isPublished) return json({ error: "Form not found" }, 404);
  return json({
    data: {
      id: form.id,
      title: form.title,
      description: form.description,
      schema: form.schema,
      isPublished: form.isPublished,
      isAnonymous: form.isAnonymous,
      publicSlug: form.publicSlug,
      status: form.status,
    },
  });
}
