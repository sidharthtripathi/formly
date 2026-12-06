import { consumePlatformCredit } from "@/lib/ai/credits";
import { FORM_SYSTEM_PROMPT } from "@/lib/ai/prompt";
import { resolveAi } from "@/lib/ai/resolve";
import { sseResponse, streamText } from "@/lib/ai/stream";
import { currentUser } from "@/lib/http";

export async function GET(request: Request) {
  const user = await currentUser();
  const prompt = new URL(request.url).searchParams.get("prompt")?.trim() ?? "";

  return sseResponse(async (send) => {
    if (!user) {
      send("ai_error", { error: "You must be signed in to generate forms." });
      return;
    }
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
        send("ai_error", { error: credit.error, credits: { used: credit.used, limit: credit.limit } });
        return;
      }
    }

    send("meta", { provider: resolved.provider.name, model: resolved.model });
    for await (const text of streamText(resolved, FORM_SYSTEM_PROMPT, prompt)) {
      send("schema_delta", { text });
    }
    send("done", {});
  });
}
