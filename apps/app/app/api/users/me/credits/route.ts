import { currentUser, json } from "@/lib/http";
import { getUserPlanAndUsage } from "@/lib/ai/credits";

export async function GET() {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const status = await getUserPlanAndUsage(user);
  return json({
    plan: status.plan,
    used: status.used,
    limit: status.limit,
    resetsAt: status.resetsAt.toISOString(),
  });
}
