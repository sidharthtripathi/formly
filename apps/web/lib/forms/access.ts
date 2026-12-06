import { prisma } from "@/lib/db-server";

export type FormRole = "owner" | "editor" | "viewer";

export async function loadFormAccess(userId: string, formId: string) {
  const form = await prisma.form.findUnique({
    where: { id: formId },
    include: { collaborators: true },
  });
  if (!form) return { form: null, role: null as FormRole | null };
  if (form.ownerId === userId) return { form, role: "owner" as const };
  const collaborator = form.collaborators.find((item) => item.userId === userId);
  if (!collaborator) return { form, role: null };
  return { form, role: collaborator.role === "viewer" ? ("viewer" as const) : ("editor" as const) };
}

export function publicForm(form: { collaborators?: unknown }) {
  const { collaborators: _collaborators, ...rest } = form as { collaborators?: unknown };
  return rest;
}
