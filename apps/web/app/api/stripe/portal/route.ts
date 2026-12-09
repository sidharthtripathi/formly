import { currentUser, json } from "@/lib/http";
import { stripeClient, stripeReturnUrl } from "@/lib/stripe";

export async function POST() {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const stripe = stripeClient();
  const returnUrl = stripeReturnUrl("/");
  if (!stripe || !returnUrl) return json({ error: "Formly billing is not configured." }, 503);
  if (!user.stripeCustomerId) return json({ error: "You do not have a billing account yet." }, 409);
  try {
    const session = await stripe.billingPortal.sessions.create({ customer: user.stripeCustomerId, return_url: returnUrl });
    return json({ data: { url: session.url }, url: session.url });
  } catch (error) {
    console.error("Formly billing portal failed", error instanceof Error ? error.name : "Unknown error");
    return json({ error: "The billing portal is temporarily unavailable." }, 502);
  }
}
