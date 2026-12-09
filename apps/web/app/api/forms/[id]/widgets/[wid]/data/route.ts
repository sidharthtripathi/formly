import { Prisma } from "@prisma/client";
import type { FormSchema } from "@formly/shared/types/form-schema";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";
import { executeFormAggregation, querySpecSchema } from "@/lib/analytics/compiler";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; wid: string }> }
) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (user.plan !== "PRO") return json({ error: "Dashboards require Formly Pro ($9/mo)." }, 403);

  const { id, wid } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);

  const widget = await prisma.dashboardWidget.findFirst({
    where: { id: wid, formId: id },
  });
  if (!widget) return json({ error: "Widget not found" }, 404);

  const forceRefresh = new URL(request.url).searchParams.get("force") === "1";

  // Frozen Snapshot (STATIC) returns cachedSnapshot directly with zero query or AI cost
  if (widget.refreshMode === "STATIC" && widget.cachedSnapshot && !forceRefresh) {
    return json({
      data: widget.cachedSnapshot,
      lastRefreshedAt: widget.lastRefreshedAt,
      refreshMode: widget.refreshMode,
    });
  }

  // Live / Auto-Refresh (SCHEDULED) re-runs compiler.ts directly against PostgreSQL — zero LLM call
  const spec = querySpecSchema.parse(widget.querySpec);
  const schema = form.schema as unknown as FormSchema;
  const freshData = await executeFormAggregation(id, schema, spec);
  const now = new Date();

  await prisma.dashboardWidget.update({
    where: { id: wid },
    data: {
      cachedSnapshot: freshData as unknown as Prisma.InputJsonObject,
      lastRefreshedAt: now,
    },
  });

  return json({
    data: freshData,
    lastRefreshedAt: now.toISOString(),
    refreshMode: widget.refreshMode,
  });
}
