import { prisma } from "@/lib/db-server";

export type FormRole = "owner" | "admin" | "editor" | "viewer";

export async function loadFormAccess(userId: string, formId: string) {
  const form = await prisma.form.findUnique({
    where: { id: formId },
    include: { collaborators: true },
  });
  if (!form) return { form: null, role: null as FormRole | null };
  if (form.ownerId === userId) return { form, role: "owner" as const };
  const collaborator = form.collaborators.find((item) => item.userId === userId);
  if (!collaborator) return { form, role: null };
  const role: FormRole | null = collaborator.role === "viewer" || collaborator.role === "editor" || collaborator.role === "admin"
    ? collaborator.role : null;
  return { form, role };
}

export function publicForm(form: { collaborators?: unknown }) {
  const { collaborators: _collaborators, ...rest } = form as { collaborators?: unknown };
  return rest;
}
