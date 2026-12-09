import { currentUser, json } from "@/lib/http";
import { checkProAiAccess } from "./credits";

export async function authorizeAi() {
  const user = await currentUser();
  if (!user) return json({ error: "Sign in to use Formly AI." }, 401);
  const access = await checkProAiAccess(user.id);
  if (!access.allowed) return json({ error: access.error }, access.status);
  return { userId: user.id };
}

export function aiFailure(error: unknown) {
  console.error("Formly AI call failed", error instanceof Error ? error.message : "Unknown error");
  return json({ error: "Formly AI could not complete that request. Please try again." }, 502);
}
