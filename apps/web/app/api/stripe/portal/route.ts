import { currentUser, json } from "@/lib/http";

export async function POST() {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  return json({ error: "Stripe billing portal is not configured on this server." }, 503);
}
