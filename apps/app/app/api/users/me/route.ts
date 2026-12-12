import { currentUser, json } from "@/lib/http";
import { getUserPlanAndUsage } from "@/lib/ai/credits";

export async function GET() {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const status = await getUserPlanAndUsage(user);
  return json({
    data: {
      id: user.id,
      email: user.email,
      name: user.name,
      image: user.avatarUrl,
      plan: status.plan,
      hasActiveSubscription: status.hasActiveSubscription,
      aiActionsThisMonth: status.used,
      monthlyAiSoftCap: status.limit,
      aiUsageResetAt: status.resetsAt.toISOString(),
      isAiUsageExhausted: status.exhausted,
      createdAt: user.createdAt,
    },
  });
}
