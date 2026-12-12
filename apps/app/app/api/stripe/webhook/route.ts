import type Stripe from "stripe";
import { stripeClient, syncSubscription } from "@/lib/stripe";
import { json } from "@/lib/http";

export async function POST(request: Request) {
  const stripe = stripeClient();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return json({ error: "Webhook not configured" }, 503);
  const signature = request.headers.get("stripe-signature");
  if (!signature) return json({ error: "Missing Stripe signature" }, 400);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return json({ error: "Invalid Stripe signature" }, 400);
  }

  try {
    let id: string | undefined;
    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        id = event.data.object.id;
        break;
      case "checkout.session.completed": {
        const subscription = event.data.object.subscription;
        id = typeof subscription === "string" ? subscription : subscription?.id;
        break;
      }
    }
    if (id) await syncSubscription(await stripe.subscriptions.retrieve(id));
    return json({ received: true });
  } catch (error) {
    console.error("Formly webhook processing failed", error instanceof Error ? error.name : "Unknown error");
    return json({ error: "Could not process subscription event" }, 500);
  }
}
