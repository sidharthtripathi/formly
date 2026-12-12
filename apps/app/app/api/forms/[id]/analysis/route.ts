import { generateText, Output } from "ai";
import { z } from "zod";
import type { FormSchema } from "@formly/shared/types/form-schema";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";
import { withModelFallback, ANALYTICS_AI_MAX_OUTPUT_TOKENS } from "@/lib/ai/router";
import { checkProAiAccess } from "@/lib/ai/credits";
import { aiFailure } from "@/lib/ai/request";

const ask = z.object({ question: z.string().trim().min(1).max(2000) });
const queryPlan = z.object({
  metric: z.enum(["count", "average", "distribution", "trend", "unsupported"]),
  fieldId: z.string().nullable(),
  days: z.number().int().min(1).max(365).nullable(),
  chart: z.enum(["bar", "pie", "line"]).nullable(),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return json({ error: "Sign in required" }, 401);
  if (user.plan !== "PRO") return json({ error: "AI analysis requires Formly Pro ($9/mo)." }, 403);
  const { id } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: "Form not found" }, 404);
  const input = ask.safeParse(await request.json().catch(() => null));
  if (!input.success) return json({ error: "Enter a question about your form responses." }, 400);

  const fields = ((form.schema as unknown as FormSchema).fields ?? []).filter((field) =>
    ["number", "yes_no", "rating", "nps", "likert_scale", "slider", "single_choice", "dropdown", "multiple_choice", "multi_select_dropdown"].includes(field.type)
  );
  try {
    const access = await checkProAiAccess(user.id);
    if (!access.allowed) return json({ error: access.error }, access.status);
    const { output } = await withModelFallback((model) =>
      generateText({
        model, output: Output.object({ schema: queryPlan }),
        system: "Select an available calculation for a question about form responses. Use days for a rolling time window, null for all time. Count and trend do not need a field. Average needs a numeric field. Distribution needs a choice, yes/no or rating field. Use unsupported for questions you cannot answer. Do not compute or invent any numbers.",
        prompt: JSON.stringify({ question: input.data.question, fields: fields.map(({ id, label, type }) => ({ id, label, type })) }),
        abortSignal: AbortSignal.any([request.signal, AbortSignal.timeout(45000)]), maxRetries: 0, maxOutputTokens: ANALYTICS_AI_MAX_OUTPUT_TOKENS,
      })
    );
    if (output.metric === "unsupported") return json({ data: { text: "Ask about response counts, trends, numeric averages, or answer distributions." } });
    const where = {
      formId: id,
      ...(output.days ? { submittedAt: { gte: new Date(Date.now() - output.days * 86400000) } } : {}),
    };
    const period = output.days ? ` in the last ${output.days} days` : "";
    if (output.metric === "count") {
      const count = await prisma.response.count({ where });
      return json({ data: { text: `${count} ${count === 1 ? "response" : "responses"}${period}.` } });
    }
    const field = fields.find((entry) => entry.id === output.fieldId);
    if (output.metric !== "trend" && !field) {
      return json({ data: { text: "Name a numeric or choice field from this form." } });
    }

    // Facts and chart values come from stored responses. The model only selects the calculation.
    const rows = await prisma.response.findMany({
      where, orderBy: { submittedAt: "asc" }, take: 10001, select: { answers: true, submittedAt: true },
    });
    if (rows.length > 10000) return json({ data: { text: "This period contains more than 10,000 responses. Ask about a shorter period to see an accurate result." } });
    if (!rows.length) return json({ data: { text: `No responses${period}.` } });
    if (output.metric === "trend") {
      const points = new Map<string, number>();
      for (const { submittedAt } of rows) {
        const day = submittedAt.toISOString().slice(0, 10);
        points.set(day, (points.get(day) ?? 0) + 1);
      }
      const data = [...points].slice(-90).map(([label, value]) => ({ label, value }));
      return json({ data: { text: `${rows.length} responses${period}. The chart shows up to 90 dates with responses (UTC).`,
        chart: { type: "line", title: "Responses by date", data } } });
    }
    const values = rows.map(({ answers }) => (answers as Record<string, unknown>)[field!.id]);
    if (output.metric === "average") {
      const numbers = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
      const average = numbers.reduce((total, value) => total + value, 0) / numbers.length;
      const text = numbers.length
        ? `The average for ${field!.label} is ${average.toLocaleString("en", { maximumFractionDigits: 2 })}, based on ${numbers.length} numeric answers${period}.`
        : `No numeric answers were recorded for ${field!.label}${period}.`;
      return json({ data: { text } });
    }
    const counts = new Map<string, number>();
    for (const value of values) {
      for (const item of Array.isArray(value) ? value : [value]) {
        if (typeof item !== "string" && typeof item !== "number" && typeof item !== "boolean") continue;
        const label = field!.options?.find((option) => option.value === item)?.label ??
          (typeof item === "boolean" ? (item ? "Yes" : "No") : String(item));
        counts.set(label, (counts.get(label) ?? 0) + 1);
      }
    }
    const data = [...counts].sort(([, a], [, b]) => b - a).slice(0, 20).map(([label, value]) => ({ label, value }));
    return json({ data: { text: data.length
      ? `Showing the most common answers for ${field!.label}${period}.`
      : `No answers were recorded for ${field!.label}${period}.`,
    ...(data.length ? { chart: { type: output.chart === "pie" ? "pie" : "bar", title: field!.label, data } } : {}) } });
  } catch (error) {
    return aiFailure(error);
  }
}
