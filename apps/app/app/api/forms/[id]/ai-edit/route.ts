import { streamObject } from "ai";
import { z } from "zod";
import { json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";
import { editOutput } from "@/lib/ai/forms";
import { aiFailure, authorizeAi } from "@/lib/ai/request";
import { FORM_AI_MAX_OUTPUT_TOKENS, getFallbackModel, getPrimaryModel } from "@/lib/ai/router";
import { formSchemaInput } from "@/lib/forms/validate";

const input = z.object({
  prompt: z.string().trim().min(1).max(12000),
  currentSchema: formSchemaInput,
  selectedFieldIds: z.array(z.string().max(80)).max(50).default([]),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ai = await authorizeAi();
  if (ai instanceof Response) return ai;

  const { id } = await params;
  const { form, role } = await loadFormAccess(ai.userId, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);
  if (role === "viewer") return json({ error: "Forbidden" }, 403);

  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !parsed.data.currentSchema.pages?.length) {
    return json({ error: "A valid form and edit request are required." }, 400);
  }

  const { prompt, currentSchema, selectedFieldIds } = parsed.data;
  const system =
    "Edit the form using only the requested changes. Use existing IDs for updates and removals. For new fields use unique keys and zero-based page indexes. Set unchanged title and description to null. Use empty lists for operations that aren't needed. Remove a field only when explicitly requested. Select conditions by field ID or by new field key.";
  const promptPayload = JSON.stringify({ request: prompt, selectedFieldIds, current: currentSchema });
  const abortSignal = AbortSignal.any([request.signal, AbortSignal.timeout(60000)]);

  try {
    const result = streamObject({
      model: getPrimaryModel(),
      schema: editOutput,
      system,
      prompt: promptPayload,
      abortSignal,
      maxOutputTokens: FORM_AI_MAX_OUTPUT_TOKENS,
    });
    return result.toTextStreamResponse();
  } catch {
    try {
      const fallback = streamObject({
        model: getFallbackModel(),
        schema: editOutput,
        system,
        prompt: promptPayload,
        abortSignal,
        maxOutputTokens: FORM_AI_MAX_OUTPUT_TOKENS,
      });
      return fallback.toTextStreamResponse();
    } catch (error) {
      return aiFailure(error);
    }
  }
}
