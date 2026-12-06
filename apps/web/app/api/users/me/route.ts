import { currentUser, json } from "@/lib/http";

export async function GET() {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  return json({
    data: {
      id: user.id,
      email: user.email,
      name: user.name,
      image: user.avatarUrl,
      plan: user.plan,
      createdAt: user.createdAt,
      preferredAiProvider: user.preferredAiProvider,
    },
  });
}
