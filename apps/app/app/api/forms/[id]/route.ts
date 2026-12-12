import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess, publicForm } from "@/lib/forms/access";
import { parseFormSchema, validatePublishingFields } from "@/lib/forms/validate";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { id } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);
  return json({ data: { ...publicForm(form), role } });
}

export async function PATCH(request: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { id } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);
  if (role === "viewer") return json({ error: "Forbidden" }, 403);

  const body = await request.json().catch(() => null);
  const data: { title?: string; description?: string | null; schema?: object; status?: "draft" | "published" | "closed"; accessMode?: "ANONYMOUS" | "EMAIL_OTP" | "AUTHENTICATED" } = {};
  if (typeof body?.title === "string" && body.title.trim()) data.title = body.title.trim();
  if (typeof body?.description === "string") data.description = body.description;
  if ((body?.accessMode === "ANONYMOUS" || body?.accessMode === "EMAIL_OTP" || body?.accessMode === "AUTHENTICATED") && (role === "owner" || role === "admin")) {
    data.accessMode = body.accessMode;
  }
  if (body?.status === "draft" || body?.status === "published" || body?.status === "closed") {
    if (role !== "owner" && role !== "admin") return json({ error: "Forbidden" }, 403);
    data.status = body.status;
  }
  if (body?.schema || data.status === "published") {
    const parsed = parseFormSchema(body?.schema ?? form.schema);
    if (!parsed.success) return json({ error: "Invalid form schema" }, 400);
    if (data.status === "published") {
      const fieldError = validatePublishingFields(parsed.data.fields);
      if (fieldError) return json({ error: fieldError }, 400);
    }
    if (body?.schema) {
      data.schema = parsed.data;
      data.title = parsed.data.title;
      if ("description" in parsed.data) data.description = parsed.data.description ?? null;
    }
  }

  const updated = await prisma.form.update({ where: { id }, data });
  return json({ data: { ...updated, role } });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { id } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);
  if (role !== "owner") return json({ error: "Forbidden" }, 403);
  await prisma.form.delete({ where: { id } });
  return json({ success: true });
}
