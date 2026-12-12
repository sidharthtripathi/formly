import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { parseFormSchema } from "@/lib/forms/validate";

export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);

  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");
  const q = searchParams.get("q")?.toLowerCase();

  const listings = await prisma.marketplaceListing.findMany({
    where: {
      ...(category ? { category } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { description: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { upvoteCount: "desc" },
    take: 50,
  });
  return json({ data: listings });
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (!title) return json({ error: "Title is required" }, 400);
  const parsed = parseFormSchema(body?.schema ?? { title, fields: [] });
  if (!parsed.success) return json({ error: "Invalid form schema" }, 400);

  const template = await prisma.template.create({
    data: {
      ownerId: user.id,
      title,
      description: typeof body?.description === "string" ? body.description : null,
      schema: parsed.data as Prisma.InputJsonObject,
      isPublic: true,
    },
  });
  const listing = await prisma.marketplaceListing.create({
    data: {
      templateId: template.id,
      publisherId: user.id,
      title,
      description: typeof body?.description === "string" ? body.description : null,
      category: typeof body?.category === "string" ? body.category : null,
      tags: Array.isArray(body?.tags) ? body.tags.filter((tag: unknown) => typeof tag === "string") : [],
    },
  });
  return json({ data: listing }, 201);
}
