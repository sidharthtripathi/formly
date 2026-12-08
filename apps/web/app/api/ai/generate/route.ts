import { z } from "zod";
import { json } from "@/lib/http";
import { generateForm } from "@/lib/ai/forms";
import { aiFailure, authorizeAi } from "@/lib/ai/request";

const input = z.object({ prompt: z.string().trim().min(1).max(12000) });

export async function POST(request: Request) {
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Enter a prompt of up to 12,000 characters." }, 400);

  try {
    const ai = await authorizeAi();
    if (ai instanceof Response) return ai;
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(60000)]);
    return json({ data: await generateForm(ai, parsed.data.prompt, signal) });
  } catch (error) {
    return aiFailure(error);
  }
}
