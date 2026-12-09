import { generateText, Output, tool, stepCountIs } from "ai";
import { z } from "zod";
import type { FormSchema } from "@formly/shared/types/form-schema";
import { json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";
import { checkProAiAccess } from "@/lib/ai/credits";
import { ANALYTICS_AI_MAX_OUTPUT_TOKENS, withModelFallback } from "@/lib/ai/router";
import { aiFailure } from "@/lib/ai/request";
import {
  executeFormAggregation,
  querySpecSchema,
  type CompiledWidgetDataset,
  type QuerySpec,
} from "@/lib/analytics/compiler";

const analystInput = z.object({
  question: z.string().trim().min(1).max(2000),
  targetWidget: z
    .object({
      id: z.string().optional(),
      title: z.string(),
      componentType: z.string(),
      querySpec: querySpecSchema,
    })
    .optional(),
});

const analystOutput = z.object({
  answer: z.string().min(1).max(2000),
  widget: z
    .object({
      title: z.string().min(1).max(120),
      componentType: z.enum([
        "MetricCard",
        "BarChartCard",
        "LineChartCard",
        "PieChartCard",
        "BreakdownTable",
      ]),
      subtitle: z.string().max(200).nullable(),
      valueLabel: z.string().max(60).nullable(),
    })
    .nullable(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { currentUser } = await import("@/lib/http");
  const user = await currentUser();
  if (!user) return json({ error: "Sign in required" }, 401);

  const { id } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);

  const access = await checkProAiAccess(user.id);
  if (!access.allowed) return json({ error: access.error }, access.status);

  const parsed = analystInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return json({ error: "Enter a question about your form responses." }, 400);
  }

  const schema = form.schema as unknown as FormSchema;
  const fieldsSummary = (schema.fields ?? []).map((f) => ({
    id: f.id,
    type: f.type,
    label: f.label,
    options: f.options?.map((o) => o.label),
  }));

  let lastQuerySpec: QuerySpec | null = null;
  let lastDataset: CompiledWidgetDataset | null = null;

  try {
    const { output } = await withModelFallback((model) =>
      generateText({
        model,
        output: Output.object({ schema: analystOutput }),
        stopWhen: stepCountIs(3),
        maxOutputTokens: ANALYTICS_AI_MAX_OUTPUT_TOKENS,
        abortSignal: AbortSignal.any([request.signal, AbortSignal.timeout(45000)]),
        system:
          "You are Formly's domain-aware data analyst for a single form. Always call runFormAggregation to inspect real response data before answering. Never invent numbers. Provide a concise plain-text answer and a matching widget specification (MetricCard for single KPIs, BarChartCard for comparisons, LineChartCard for trends over time, PieChartCard for part-to-whole shares, BreakdownTable for detailed lists).",
        prompt: JSON.stringify({
          formTitle: form.title,
          domainProfile: form.domainProfile ?? null,
          fields: fieldsSummary,
          targetWidgetToRefine: parsed.data.targetWidget ?? null,
          question: parsed.data.question,
        }),
        tools: {
          runFormAggregation: tool({
            description: "Run a deterministic aggregation query against this form's responses.",
            inputSchema: querySpecSchema,
            execute: async (spec) => {
              const dataset = await executeFormAggregation(id, schema, spec);
              lastQuerySpec = spec;
              lastDataset = dataset;
              return dataset;
            },
          }),
        },
      })
    );

    const widgetDraft =
      output.widget && lastQuerySpec && lastDataset
        ? {
            title: output.widget.title,
            componentType: output.widget.componentType,
            querySpec: lastQuerySpec,
            uiSpec: {
              component: output.widget.componentType,
              props: {
                title: output.widget.title,
                subtitle: output.widget.subtitle ?? undefined,
                valueLabel: output.widget.valueLabel ?? "Responses",
              },
            },
            data: lastDataset,
          }
        : null;

    return json({
      data: {
        text: output.answer,
        widgetDraft,
      },
    });
  } catch (error) {
    return aiFailure(error);
  }
}
