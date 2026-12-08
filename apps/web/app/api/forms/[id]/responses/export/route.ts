import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";

type Ctx = { params: Promise<{ id: string }> };

function escapeCSV(cell: unknown) {
  const value = typeof cell === "object" && cell !== null ? JSON.stringify(cell) : String(cell ?? "");
  const str = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  if (str.includes(",") || str.includes('"') || /[\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(_request: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { id } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);

  const responses = await prisma.response.findMany({ where: { formId: id }, orderBy: { submittedAt: "asc" } });
  const fields = ((form.schema as { fields?: Array<{ id: string; label: string }> }).fields) ?? [];
  const headers = ["Submitted At", ...fields.map((field) => field.label)];
  const rows = responses.map((response) => [
    response.submittedAt.toISOString(),
    ...fields.map((field) => (response.answers as Record<string, unknown>)?.[field.id] ?? ""),
  ]);
  const csv = [headers, ...rows].map((row) => row.map(escapeCSV).join(",")).join("\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="responses-${id}.csv"`,
    },
  });
}
