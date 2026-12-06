import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Ctx) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const { id } = await params;
  const listing = await prisma.marketplaceListing.findUnique({ where: { id } });
  if (!listing) return json({ error: "Listing not found" }, 404);
  const template = await prisma.template.findUnique({ where: { id: listing.templateId } });
  if (!template) return json({ error: "Template not found" }, 404);

  const form = await prisma.form.create({
    data: {
      ownerId: user.id,
      title: template.title,
      description: template.description,
      schema: template.schema ?? {},
    },
  });
  await prisma.marketplaceListing.update({
    where: { id },
    data: { copyCount: listing.copyCount + 1 },
  });
  return json({ data: form }, 201);
}
