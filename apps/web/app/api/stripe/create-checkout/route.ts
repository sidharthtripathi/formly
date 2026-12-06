import { currentUser, json } from "@/lib/http";

export async function POST() {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_PRO_PRICE_ID) {
    return json({ error: "Stripe is not configured on this server." }, 503);
  }
  return json({ error: "Stripe checkout is not wired yet. Add STRIPE_SECRET_KEY and a price, then reconnect billing." }, 503);
}
