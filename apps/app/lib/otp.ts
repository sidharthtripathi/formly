import { createHmac, timingSafeEqual } from "node:crypto";
import { generateRandomIntegerNumber } from "@oslojs/crypto/random";
import { sha256 } from "@oslojs/crypto/sha2";
import { Resend } from "resend";

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes to complete form submission

function getSigningSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required for OTP verification");
  return secret;
}

export function generateOtpCode(): string {
  const randomInt = generateRandomIntegerNumber(
    { read: (bytes) => crypto.getRandomValues(bytes) },
    1_000_000
  );
  return String(randomInt).padStart(6, "0");
}

export function hashOtpCode(formId: string, email: string, code: string): string {
  const input = new TextEncoder().encode(`${formId}:${email.toLowerCase().trim()}:${code}`);
  const digest = sha256(input);
  return Buffer.from(digest).toString("hex");
}

export function signOtpVerificationToken(formId: string, email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      formId,
      email: email.toLowerCase().trim(),
      exp: Date.now() + OTP_TOKEN_TTL_MS,
    })
  ).toString("base64url");
  const sig = createHmac("sha256", getSigningSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyOtpVerificationToken(
  token: string,
  expectedFormId: string
): { email: string } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = createHmac("sha256", getSigningSecret()).update(payload).digest();
  const actualSig = Buffer.from(sig, "base64url");
  if (actualSig.length !== expectedSig.length || !timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      formId?: string;
      email?: string;
      exp?: number;
    };
    if (
      parsed.formId !== expectedFormId ||
      typeof parsed.email !== "string" ||
      typeof parsed.exp !== "number" ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return { email: parsed.email };
  } catch {
    return null;
  }
}

export async function sendOtpEmail(email: string, code: string, formTitle: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured on the server");
  }
  const resend = new Resend(apiKey);
  const from = process.env.RESEND_FROM_EMAIL || "Formly <noreply@formly.app>";
  await resend.emails.send({
    from,
    to: email,
    subject: `Your verification code for ${formTitle}`,
    text: `Your 6-digit verification code for "${formTitle}" is: ${code}\n\nThis code expires in 10 minutes.`,
  });
}

export { OTP_TTL_MS, OTP_TOKEN_TTL_MS };
