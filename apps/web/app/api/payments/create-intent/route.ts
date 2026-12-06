import { json } from "@/lib/http";

export async function POST() {
  if (!process.env.STRIPE_SECRET_KEY) {
    return json({ error: "Card payments are not configured on this server." }, 503);
  }
  return json({ error: "Payment intents are not configured yet." }, 503);
}
