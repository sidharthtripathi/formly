import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { ensurePersonalWorkspace, listUserWorkspaces } from "@/lib/workspaces";
import { slugify } from "@formly/shared/utils";

const createWorkspaceInput = z.object({
  name: z.string().trim().min(1).max(80),
});

export async function GET() {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  await ensurePersonalWorkspace(user.id, user.name);
  const memberships = await listUserWorkspaces(user.id);
  return json({
    data: memberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      slug: m.workspace.slug,
      role: m.role,
      formCount: m.workspace._count.forms,
      memberCount: m.workspace._count.members,
      createdAt: m.workspace.createdAt,
    })),
  });
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);

  const parsed = createWorkspaceInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Workspace name is required (max 80 chars)." }, 400);

  const slug = `${slugify(parsed.data.name).slice(0, 40) || "workspace"}-${randomUUID().slice(0, 8)}`;
  const workspace = await prisma.workspace.create({
    data: {
      name: parsed.data.name,
      slug,
      ownerId: user.id,
      members: {
        create: {
          userId: user.id,
          role: "OWNER",
        },
      },
    },
  });

  return json({ data: { ...workspace, role: "OWNER" } }, 201);
}
