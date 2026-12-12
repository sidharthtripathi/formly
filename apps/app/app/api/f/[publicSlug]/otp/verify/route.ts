import { z } from "zod";
import { prisma } from "@/lib/db-server";
import { json } from "@/lib/http";
import { hashOtpCode, OTP_TOKEN_TTL_MS, signOtpVerificationToken } from "@/lib/otp";
import { fieldMediaCookie, fieldMediaPath } from "@/lib/forms/field-media";

const verifyInput = z.object({
  email: z.string().trim().email().max(254),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code"),
});

const MAX_ATTEMPTS = 5;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ publicSlug: string }> }
) {
  const { publicSlug } = await params;
  const form = await prisma.form.findUnique({
    where: { publicSlug },
    select: { id: true, status: true, isPublished: true, accessMode: true },
  });

  if (!form?.isPublished || form.status !== "published") {
    return json({ error: "Form not found or not open" }, 404);
  }
  if (form.accessMode !== "EMAIL_OTP") {
    return json({ error: "This form does not use email OTP verification" }, 400);
  }

  const parsed = verifyInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message ?? "Invalid code" }, 400);
  }

  const email = parsed.data.email.toLowerCase().trim();
  const challenge = await prisma.emailOtpChallenge.findFirst({
    where: {
      formId: form.id,
      email,
      verified: false,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!challenge) {
    return json({ error: "No active verification code found. Request a new code." }, 404);
  }
  if (challenge.expiresAt < new Date()) {
    return json({ error: "Verification code expired. Request a new code." }, 410);
  }
  if (challenge.attempts >= MAX_ATTEMPTS) {
    return json({ error: "Too many failed attempts. Request a new verification code." }, 429);
  }

  const candidateHash = hashOtpCode(form.id, email, parsed.data.code);
  if (candidateHash !== challenge.codeHash) {
    await prisma.emailOtpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
    });
    const remaining = MAX_ATTEMPTS - (challenge.attempts + 1);
    return json(
      {
        error:
          remaining > 0
            ? `Incorrect code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
            : "Too many failed attempts. Request a new verification code.",
      },
      400
    );
  }

  await prisma.emailOtpChallenge.update({
    where: { id: challenge.id },
    data: { verified: true },
  });

  const otpVerificationToken = signOtpVerificationToken(form.id, email);
  const response = json({ data: { verified: true, email, otpVerificationToken } });
  response.cookies.set(fieldMediaCookie(form.id), otpVerificationToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(request.url).protocol === "https:",
    path: fieldMediaPath(form.id),
    maxAge: OTP_TOKEN_TTL_MS / 1000,
  });
  return response;
}
