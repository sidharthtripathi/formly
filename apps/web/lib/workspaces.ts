import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db-server";
import { slugify } from "@formly/shared/utils";

export async function ensurePersonalWorkspace(userId: string, userName?: string | null) {
  const existing = await prisma.workspaceMember.findFirst({
    where: { userId },
    include: { workspace: true },
    orderBy: { workspace: { createdAt: "asc" } },
  });
  if (existing) return existing.workspace;

  const baseName = userName?.trim() ? `${userName.trim().split(" ")[0]}'s Workspace` : "Personal Workspace";
  const slug = `${slugify(baseName).slice(0, 40) || "workspace"}-${randomUUID().slice(0, 8)}`;

  return prisma.workspace.create({
    data: {
      name: baseName,
      slug,
      ownerId: userId,
      members: {
        create: {
          userId,
          role: "OWNER",
        },
      },
    },
  });
}

export async function listUserWorkspaces(userId: string) {
  await ensurePersonalWorkspace(userId);
  return prisma.workspaceMember.findMany({
    where: { userId },
    include: {
      workspace: {
        include: {
          _count: { select: { forms: true, members: true } },
        },
      },
    },
    orderBy: { workspace: { createdAt: "asc" } },
  });
}
