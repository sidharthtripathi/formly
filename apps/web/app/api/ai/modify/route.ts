import { consumePlatformCredit } from "@/lib/ai/credits";
import { FORM_SYSTEM_PROMPT } from "@/lib/ai/prompt";
import { resolveAi } from "@/lib/ai/resolve";
import { sseResponse, streamText } from "@/lib/ai/stream";
import { currentUser } from "@/lib/http";

export async function POST(request: Request) {
  const user = await currentUser();
  const body = await request.json().catch(() => null);

  return sseResponse(async (send) => {
    if (!user) {
      send("ai_error", { error: "You must be signed in." });
      return;
    }
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) {
      send("ai_error", { error: "Prompt is required" });
      return;
    }

    const resolved = await resolveAi(user.id);
    if ("error" in resolved) {
      send("ai_error", { error: resolved.error });
      return;
    }
    if (resolved.source === "server") {
      const credit = await consumePlatformCredit(user.id);
      if (!credit.allowed) {
        send("ai_error", { error: credit.error });
        return;
      }
    }

    const selected = typeof body?.selectedFieldId === "string" ? `\nSelected field id: ${body.selectedFieldId}` : "";
    const userPrompt = `Current form schema:\n${JSON.stringify(body?.currentSchema ?? {})}${selected}\n\nChange request: ${prompt}\nReturn the complete updated FormSchema JSON only.`;
    for await (const text of streamText(resolved, FORM_SYSTEM_PROMPT, userPrompt)) {
      send("schema_delta", { text });
    }
    send("done", {});
  });
}
