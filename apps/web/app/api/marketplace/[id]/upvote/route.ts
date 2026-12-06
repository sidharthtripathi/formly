import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { id } = await params;
  const listing = await prisma.marketplaceListing.findUnique({ where: { id } });
  if (!listing) return json({ error: "Listing not found" }, 404);

  const existing = await prisma.marketplaceUpvote.findUnique({
    where: { userId_listingId: { userId: user.id, listingId: id } },
  });

  if (existing) {
    await prisma.marketplaceUpvote.delete({ where: { userId_listingId: { userId: user.id, listingId: id } } });
    await prisma.marketplaceListing.update({
      where: { id },
      data: { upvoteCount: Math.max(0, listing.upvoteCount - 1) },
    });
    return json({ upvoted: false });
  }

  await prisma.marketplaceUpvote.create({ data: { userId: user.id, listingId: id } });
  await prisma.marketplaceListing.update({
    where: { id },
    data: { upvoteCount: listing.upvoteCount + 1 },
  });
  return json({ upvoted: true });
}
