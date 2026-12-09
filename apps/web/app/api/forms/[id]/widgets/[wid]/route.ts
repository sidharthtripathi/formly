import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";

const patchWidgetInput = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  refreshMode: z.enum(["STATIC", "SCHEDULED"]).optional(),
  refreshIntervalSec: z.number().int().min(15).max(86400).nullable().optional(),
  position: z.number().int().min(0).optional(),
  uiSpec: z.record(z.unknown()).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; wid: string }> }
) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (user.plan !== "PRO") return json({ error: "Dashboards require Formly Pro ($9/mo)." }, 403);

  const { id, wid } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);
  if (role === "viewer") return json({ error: "Forbidden" }, 403);

  const existing = await prisma.dashboardWidget.findFirst({
    where: { id: wid, formId: id },
  });
  if (!existing) return json({ error: "Widget not found" }, 404);

  const parsed = patchWidgetInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid widget update" }, 400);

  const nextRefreshMode = parsed.data.refreshMode ?? existing.refreshMode;
  const updated = await prisma.dashboardWidget.update({
    where: { id: wid },
    data: {
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.refreshMode !== undefined ? { refreshMode: parsed.data.refreshMode } : {}),
      ...(nextRefreshMode === "STATIC"
        ? { refreshIntervalSec: null }
        : parsed.data.refreshIntervalSec !== undefined
        ? { refreshIntervalSec: parsed.data.refreshIntervalSec }
        : {}),
      ...(parsed.data.position !== undefined ? { position: parsed.data.position } : {}),
      ...(parsed.data.uiSpec !== undefined
        ? { uiSpec: parsed.data.uiSpec as Prisma.InputJsonObject }
        : {}),
    },
  });

  return json({ data: updated });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; wid: string }> }
) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (user.plan !== "PRO") return json({ error: "Dashboards require Formly Pro ($9/mo)." }, 403);

  const { id, wid } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);
  if (role === "viewer") return json({ error: "Forbidden" }, 403);

  const deleted = await prisma.dashboardWidget.deleteMany({
    where: { id: wid, formId: id },
  });
  if (!deleted.count) return json({ error: "Widget not found" }, 404);

  return json({ success: true });
}
