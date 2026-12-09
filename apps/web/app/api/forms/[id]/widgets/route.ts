import { Prisma } from "@prisma/client";
import { z } from "zod";
import type { FormSchema } from "@formly/shared/types/form-schema";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";
import { executeFormAggregation, querySpecSchema } from "@/lib/analytics/compiler";

const createWidgetInput = z.object({
  title: z.string().trim().min(1).max(120),
  componentType: z.enum([
    "MetricCard",
    "BarChartCard",
    "LineChartCard",
    "PieChartCard",
    "BreakdownTable",
  ]),
  querySpec: querySpecSchema,
  uiSpec: z.record(z.unknown()),
  refreshMode: z.enum(["STATIC", "SCHEDULED"]).default("STATIC"),
  refreshIntervalSec: z.number().int().min(15).max(86400).nullable().optional(),
  cachedSnapshot: z.unknown().optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (user.plan !== "PRO") return json({ error: "Dashboards require Formly Pro ($9/mo)." }, 403);

  const { id } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);

  const widgets = await prisma.dashboardWidget.findMany({
    where: { formId: id },
    orderBy: [{ position: "asc" }, { lastRefreshedAt: "asc" }],
  });

  return json({ data: widgets });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (user.plan !== "PRO") return json({ error: "Dashboards require Formly Pro ($9/mo)." }, 403);

  const { id } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);
  if (role === "viewer") return json({ error: "Forbidden" }, 403);

  const parsed = createWidgetInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid widget payload" }, 400);

  const schema = form.schema as unknown as FormSchema;
  const snapshot =
    parsed.data.cachedSnapshot ??
    (await executeFormAggregation(id, schema, parsed.data.querySpec));

  const count = await prisma.dashboardWidget.count({ where: { formId: id } });

  const widget = await prisma.dashboardWidget.create({
    data: {
      formId: id,
      title: parsed.data.title,
      componentType: parsed.data.componentType,
      querySpec: parsed.data.querySpec as unknown as Prisma.InputJsonObject,
      uiSpec: parsed.data.uiSpec as Prisma.InputJsonObject,
      refreshMode: parsed.data.refreshMode,
      refreshIntervalSec:
        parsed.data.refreshMode === "SCHEDULED"
          ? parsed.data.refreshIntervalSec ?? 300
          : null,
      cachedSnapshot: snapshot as Prisma.InputJsonObject,
      position: count,
    },
  });

  return json({ data: widget }, 201);
}
