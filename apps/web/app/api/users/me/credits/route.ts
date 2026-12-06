import { creditStatus } from "@/lib/ai/credits";
import { resolveAi } from "@/lib/ai/resolve";
import { currentUser, json } from "@/lib/http";

export async function GET() {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const resolved = await resolveAi(user.id);
  const usingOwnKey = "source" in resolved && resolved.source === "user";
  const status = await creditStatus(user.id, usingOwnKey);
  if (!status) return json({ error: "User not found" }, 404);
  return json(status);
}
