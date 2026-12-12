import { prisma } from "@/lib/db-server";

const BURST_LIMIT_PER_HOUR = 30;
const ONE_HOUR_MS = 60 * 60 * 1000;

// In-memory sliding window for burst protection (30 req/hr per user)
const burstWindows = new Map<string, number[]>();

function checkBurstLimit(userId: string): boolean {
  const now = Date.now();
  const cutoff = now - ONE_HOUR_MS;
  const timestamps = (burstWindows.get(userId) ?? []).filter((t) => t > cutoff);
  if (timestamps.length >= BURST_LIMIT_PER_HOUR) {
    burstWindows.set(userId, timestamps);
    return false;
  }
  timestamps.push(now);
  burstWindows.set(userId, timestamps);
  return true;
}

export function isSubscriptionActive(
  plan: "FREE" | "PRO",
  subscriptions: Array<{ status: string | null; currentPeriodEnd: Date | null }>,
  now = new Date(),
) {
  if (plan !== "PRO") return false;
  if (subscriptions.length === 0) return true;
  return subscriptions.some(
    (sub) => sub.status === "active" && (!sub.currentPeriodEnd || sub.currentPeriodEnd > now),
  );
}

export function getMonthlyUsageSnapshot(
  user: { aiActionsThisMonth: number; monthlyAiSoftCap: number; aiUsageResetAt: Date },
  now = new Date(),
) {
  const expired = now >= user.aiUsageResetAt;
  const used = expired ? 0 : user.aiActionsThisMonth;
  const resetsAt = expired
    ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
    : user.aiUsageResetAt;
  return {
    used,
    limit: user.monthlyAiSoftCap,
    resetsAt,
    exhausted: used >= user.monthlyAiSoftCap,
  };
}

export async function getUserPlanAndUsage(user: {
  id: string;
  plan: "FREE" | "PRO";
  aiActionsThisMonth: number;
  monthlyAiSoftCap: number;
  aiUsageResetAt: Date;
}) {
  const subscriptions = await prisma.subscription.findMany({
    where: { userId: user.id },
    select: { status: true, currentPeriodEnd: true },
  });
  const now = new Date();
  const hasActiveSubscription = isSubscriptionActive(user.plan, subscriptions, now);
  const usage = getMonthlyUsageSnapshot(user, now);
  return {
    plan: (hasActiveSubscription ? "PRO" : "FREE") as "FREE" | "PRO",
    hasActiveSubscription,
    ...usage,
  };
}

export async function checkProAiAccess(userId: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.user.findUnique({
      where: { id: userId },
      include: { subscriptions: { select: { status: true, currentPeriodEnd: true } } },
    });
    if (!user) return { allowed: false as const, status: 404, error: "User not found" };
    if (!isSubscriptionActive(user.plan, user.subscriptions)) {
      return {
        allowed: false as const,
        status: 403,
        error: "AI features require an active Formly Pro subscription ($9/mo).",
      };
    }

    const now = new Date();
    const { used, resetsAt, exhausted } = getMonthlyUsageSnapshot(user, now);
    if (exhausted) {
      return {
        allowed: false as const,
        status: 429,
        error: "Your monthly AI usage is over. Please wait until your usage resets next month.",
      };
    }

    if (!checkBurstLimit(userId)) {
      return {
        allowed: false as const,
        status: 429,
        error: "Too many AI requests in a short time. Please wait a few minutes and try again.",
      };
    }

    await tx.user.update({
      where: { id: userId },
      data: { aiActionsThisMonth: used + 1, aiUsageResetAt: resetsAt },
    });

    return { allowed: true as const };
  });
}
