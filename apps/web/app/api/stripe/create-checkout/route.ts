import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { stripeClient, stripeReturnUrl } from "@/lib/stripe";

export async function POST() {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (user.plan === "PRO") return json({ error: "You already have a Pro subscription." }, 409);
  const stripe = stripeClient();
  const price = process.env.STRIPE_PRO_PRICE_ID;
  const returnUrl = stripeReturnUrl("/");
  if (!stripe || !price || !returnUrl || !process.env.STRIPE_WEBHOOK_SECRET) {
    return json({ error: "Formly billing is not configured." }, 503);
  }
  try {
    const customer = user.stripeCustomerId ?? (await stripe.customers.create(
      { email: user.email, metadata: { formlyUserId: user.id } },
      { idempotencyKey: `formly-customer-${user.id}` }
    )).id;
    if (!user.stripeCustomerId) {
      await prisma.user.update({ where: { id: user.id }, data: { stripeCustomerId: customer } });
    }
    const session = await stripe.checkout.sessions.create({
      mode: "subscription", customer, line_items: [{ price, quantity: 1 }],
      success_url: returnUrl, cancel_url: returnUrl, client_reference_id: user.id,
    });
    if (!session.url) return json({ error: "Checkout is temporarily unavailable." }, 502);
    return json({ data: { url: session.url }, url: session.url });
  } catch (error) {
    console.error("Formly checkout failed", error instanceof Error ? error.name : "Unknown error");
    return json({ error: "Checkout is temporarily unavailable." }, 502);
  }
}
