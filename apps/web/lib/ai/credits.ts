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

export async function checkProAiAccess(userId: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) return { allowed: false as const, status: 404, error: "User not found" };
    if (user.plan !== "PRO") {
      return {
        allowed: false as const,
        status: 403,
        error: "AI features require Formly Pro ($9/mo).",
      };
    }

    if (!checkBurstLimit(userId)) {
      return {
        allowed: false as const,
        status: 429,
        error: "Too many AI requests in a short time. Please wait a few minutes and try again.",
      };
    }

    const now = new Date();
    const expired = now >= user.aiUsageResetAt;
    const used = expired ? 0 : user.aiActionsThisMonth;
    const resetsAt = expired
      ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
      : user.aiUsageResetAt;

    const nextUsed = used + 1;
    if (nextUsed > user.monthlyAiSoftCap) {
      console.warn(`Pro user ${userId} exceeded monthly AI soft cap (${nextUsed}/${user.monthlyAiSoftCap})`);
    }

    await tx.user.update({
      where: { id: userId },
      data: { aiActionsThisMonth: nextUsed, aiUsageResetAt: resetsAt },
    });

    return { allowed: true as const };
  });
}
