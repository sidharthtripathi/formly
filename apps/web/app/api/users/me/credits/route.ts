import { currentUser, json } from "@/lib/http";

export async function GET() {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  return json({ plan: user.plan });
}
