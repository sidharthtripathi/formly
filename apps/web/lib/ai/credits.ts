import { prisma } from "@/lib/db-server";

const FREE_LIMIT = 20;

export async function consumePlatformCredit(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { allowed: false as const, error: "User not found" };
  if (user.plan === "pro") {
    return { allowed: true as const, used: user.aiCreditsUsed, limit: -1 };
  }

  const now = new Date();
  let used = user.aiCreditsUsed;
  let resetsAt = user.aiCreditsResetAt;
  if (now >= resetsAt) {
    used = 0;
    resetsAt = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  }
  if (used >= FREE_LIMIT) {
    return {
      allowed: false as const,
      error: "AI credits for the server key are used up. Add your own provider key in Settings → AI, or wait until the monthly reset.",
      used,
      limit: FREE_LIMIT,
    };
  }

  await prisma.user.update({
    where: { id: userId },
    data: { aiCreditsUsed: used + 1, aiCreditsResetAt: resetsAt },
  });
  return { allowed: true as const, used: used + 1, limit: FREE_LIMIT };
}

export async function creditStatus(userId: string, usingOwnKey: boolean) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return null;
  if (usingOwnKey || user.plan === "pro") {
    return { used: user.aiCreditsUsed, limit: -1, resetsAt: user.aiCreditsResetAt };
  }

  const now = new Date();
  if (now >= user.aiCreditsResetAt) {
    const resetsAt = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    await prisma.user.update({
      where: { id: userId },
      data: { aiCreditsUsed: 0, aiCreditsResetAt: resetsAt },
    });
    return { used: 0, limit: FREE_LIMIT, resetsAt };
  }

  return { used: user.aiCreditsUsed, limit: FREE_LIMIT, resetsAt: user.aiCreditsResetAt };
}
