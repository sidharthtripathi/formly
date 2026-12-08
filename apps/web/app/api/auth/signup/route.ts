import { Prisma } from "@prisma/client";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db-server";
import { json } from "@/lib/http";

const signup = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8).refine((value) => Buffer.byteLength(value) <= 72),
  name: z.string().trim().max(120).optional(),
});

export async function POST(request: Request) {
  const input = signup.safeParse(await request.json().catch(() => null));
  if (!input.success) return json({ error: "Enter a valid email and a password of at least 8 characters and at most 72 bytes." }, 400);
  const { email, password, name } = input.data;
  try {
    const user = await prisma.user.create({
      data: { email, passwordHash: await bcrypt.hash(password, 12), name: name || null },
      select: { id: true, email: true, name: true },
    });
    return json({ data: user }, 201);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return json({ error: "An account with that email already exists." }, 409);
    }
    console.error("Formly signup failed", error instanceof Error ? error.name : "Unknown error");
    return json({ error: "Failed to create account." }, 500);
  }
}
