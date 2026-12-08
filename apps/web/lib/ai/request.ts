import { currentUser, json } from "@/lib/http";
import { resolveAi } from "./resolve";
import { consumePlatformCredit } from "./credits";

export async function authorizeAi() {
  const user = await currentUser();
  if (!user) return json({ error: "Sign in to use Formly AI." }, 401);
  const ai = await resolveAi(user.id);
  if ("error" in ai) return json({ error: ai.error }, 409);
  if (ai.source === "server") {
    const credit = await consumePlatformCredit(user.id);
    if (!credit.allowed) return json({ error: credit.error }, 429);
  }
  return ai;
}

export function aiFailure(error: unknown) {
  console.error("Formly AI call failed", error instanceof Error ? error.name : "Unknown error");
  return json({ error: "The AI provider could not create a valid form. Check the selected provider and model, or try again." }, 502);
}
