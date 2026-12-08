import { z } from "zod";
import type { FormSchema } from "@formly/shared/types/form-schema";
import { json } from "@/lib/http";
import { editForm } from "@/lib/ai/forms";
import { aiFailure, authorizeAi } from "@/lib/ai/request";
import { formSchemaInput } from "@/lib/forms/validate";

const input = z.object({
  prompt: z.string().trim().min(1).max(12000),
  currentSchema: formSchemaInput,
  selectedFieldIds: z.array(z.string().max(80)).max(50).default([]),
});

export async function POST(request: Request) {
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !parsed.data.currentSchema.pages?.length) {
    return json({ error: "A valid form and edit request are required." }, 400);
  }

  try {
    const { prompt, currentSchema, selectedFieldIds } = parsed.data;
    const ai = await authorizeAi();
    if (ai instanceof Response) return ai;
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(60000)]);
    const updated = await editForm(ai, prompt, currentSchema as unknown as FormSchema, selectedFieldIds, signal);
    if (!formSchemaInput.safeParse(updated).success) return json({ error: "The resulting form is too large or invalid." }, 422);
    return json({ data: updated });
  } catch (error) {
    return aiFailure(error);
  }
}
