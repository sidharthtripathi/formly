import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { id } = await params;
  const listing = await prisma.marketplaceListing.findUnique({ where: { id } });
  if (!listing) return json({ error: "Listing not found" }, 404);
  if (listing.publisherId !== user.id) return json({ error: "Forbidden" }, 403);
  await prisma.marketplaceListing.delete({ where: { id } });
  return json({ success: true });
}
