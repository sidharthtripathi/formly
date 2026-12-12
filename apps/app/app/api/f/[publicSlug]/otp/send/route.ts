import { z } from "zod";
import { prisma } from "@/lib/db-server";
import { json } from "@/lib/http";
import { generateOtpCode, hashOtpCode, OTP_TTL_MS, sendOtpEmail } from "@/lib/otp";

const sendInput = z.object({
  email: z.string().trim().email().max(254),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ publicSlug: string }> }
) {
  const { publicSlug } = await params;
  const form = await prisma.form.findUnique({
    where: { publicSlug },
    select: { id: true, title: true, status: true, isPublished: true, accessMode: true },
  });

  if (!form?.isPublished || form.status !== "published") {
    return json({ error: "Form not found or not open" }, 404);
  }
  if (form.accessMode !== "EMAIL_OTP") {
    return json({ error: "This form does not use email OTP verification" }, 400);
  }

  const parsed = sendInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return json({ error: "Enter a valid email address" }, 400);
  }

  const email = parsed.data.email.toLowerCase().trim();
  const code = generateOtpCode();
  const codeHash = hashOtpCode(form.id, email, code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await prisma.emailOtpChallenge.create({
    data: {
      formId: form.id,
      email,
      codeHash,
      expiresAt,
    },
  });

  await sendOtpEmail(email, code, form.title);

  return json({ data: { sent: true, email, expiresAt: expiresAt.toISOString() } });
}
