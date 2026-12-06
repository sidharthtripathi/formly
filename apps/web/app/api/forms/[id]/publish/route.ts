import { randomUUID } from "crypto";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { id } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);
  if (role !== "owner") return json({ error: "Forbidden" }, 403);

  const slug = form.publicSlug ?? `${id.slice(0, 8)}-${randomUUID().split("-")[0]}`;
  const published = await prisma.form.update({
    where: { id },
    data: { isPublished: true, status: "published", publicSlug: slug },
  });
  return json({ data: published });
}
