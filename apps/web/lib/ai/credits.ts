import { prisma } from "@/lib/db-server";

const FREE_LIMIT = 20;

export async function consumePlatformCredit(userId: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) return { allowed: false as const, error: "User not found" };
    if (user.plan === "pro") return { allowed: true as const, used: user.aiCreditsUsed, limit: -1 };

    const now = new Date();
    const expired = now >= user.aiCreditsResetAt;
    const used = expired ? 0 : user.aiCreditsUsed;
    const resetsAt = expired ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)) : user.aiCreditsResetAt;
    if (used >= FREE_LIMIT) {
      return { allowed: false as const, error: "AI credits are used up. Add your own provider key in Settings → AI, or wait for the monthly reset.", used, limit: FREE_LIMIT };
    }

    await tx.user.update({ where: { id: userId }, data: { aiCreditsUsed: used + 1, aiCreditsResetAt: resetsAt } });
    return { allowed: true as const, used: used + 1, limit: FREE_LIMIT };
  });
}

export async function creditStatus(userId: string, usingOwnKey: boolean) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return null;
  if (usingOwnKey || user.plan === "pro") {
    return { used: user.aiCreditsUsed, limit: -1, resetsAt: user.aiCreditsResetAt };
  }

  const now = new Date();
  if (now >= user.aiCreditsResetAt) {
    const resetsAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    return { used: 0, limit: FREE_LIMIT, resetsAt };
  }

  return { used: user.aiCreditsUsed, limit: FREE_LIMIT, resetsAt: user.aiCreditsResetAt };
}
