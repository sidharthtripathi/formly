import Stripe from "stripe";
import { prisma } from "@/lib/db-server";

export function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  return key ? new Stripe(key, { maxNetworkRetries: 1 }) : null;
}

export function stripeReturnUrl(path: string) {
  const configured = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL;
  if (!configured) return null;
  const base = new URL(configured);
  if (base.protocol !== "https:" && !(base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname))) {
    return null;
  }
  return new URL(path, base).toString();
}

export async function syncSubscription(subscription: Stripe.Subscription) {
  const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
  const user = await prisma.user.findFirst({ where: { stripeCustomerId: customerId }, select: { id: true } });
  const purchase = subscription.items.data.find((item) => item.price.id === process.env.STRIPE_PRO_PRICE_ID);
  if (!user || !purchase) return;

  let status: "active" | "past_due" | "canceled" = "canceled";
  if (subscription.status === "active" || subscription.status === "trialing") status = "active";
  if (subscription.status === "past_due") status = "past_due";

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
    const data = { stripePriceId: purchase.price.id, status, currentPeriodEnd: new Date(subscription.current_period_end * 1000) };
    await tx.subscription.upsert({
      where: { stripeSubscriptionId: subscription.id },
      create: { userId: user.id, stripeSubscriptionId: subscription.id, ...data },
      update: data,
    });
    const paid = await tx.subscription.findFirst({ where: { userId: user.id, status: "active" }, select: { id: true } });
    await tx.user.update({ where: { id: user.id }, data: { plan: paid ? "pro" : "free" } });
  });
}
