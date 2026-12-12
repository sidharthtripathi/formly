"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageRenderer } from "./PageRenderer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { motion } from "framer-motion";
import { MailCheck } from "lucide-react";
import type { FormSchema } from "@formly/shared/types/form-schema";
import type { FormAccessMode } from "@formly/shared/types/api";

interface FormFillerProps {
  form: {
    id: string;
    title: string;
    description?: string | null;
    schema: FormSchema;
    status: string;
    publicSlug?: string | null;
    accessMode?: FormAccessMode;
  };
}

export function FormFiller({ form }: FormFillerProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [otpToken, setOtpToken] = useState<string | undefined>(undefined);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [otpError, setOtpError] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);

  if (form.status !== "published") {
    return (
      <div className="text-center py-12 space-y-4">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.3, type: "spring" }}
        >
          <Card className="max-w-sm mx-auto">
            <CardContent className="pt-6">
              <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h2 className="text-xl font-semibold mb-2">{form.status === "scheduled" ? "Form Opens Soon" : "Form Closed"}</h2>
              <p className="text-muted-foreground mb-4">{form.status === "scheduled" ? "This form is not accepting responses yet." : "This form is no longer accepting responses."}</p>
              <Button variant="outline" onClick={() => router.push("/")}>
                Go Home
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    );
  }

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.publicSlug) return;
    setOtpError("");
    setOtpLoading(true);
    try {
      const res = await fetch(`/api/f/${form.publicSlug}/otp/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not send verification code");
      setCodeSent(true);
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : "Could not send verification code");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.publicSlug) return;
    setOtpError("");
    setOtpLoading(true);
    try {
      const res = await fetch(`/api/f/${form.publicSlug}/otp/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Invalid verification code");
      setOtpToken(json.data.otpVerificationToken);
      setVerifiedEmail(json.data.email);
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setOtpLoading(false);
    }
  };

  const needsOtp = form.accessMode === "EMAIL_OTP" && !otpToken;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="max-w-2xl mx-auto"
    >
      <div className="mb-8">
        <h1 className="text-2xl font-bold mb-2">{form.title}</h1>
        {form.description && (
          <p className="whitespace-pre-wrap text-muted-foreground">{form.description}</p>
        )}
        {verifiedEmail && (
          <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-2 flex items-center gap-1.5">
            <MailCheck className="w-3.5 h-3.5" />
            Verified as {verifiedEmail}
          </p>
        )}
      </div>

      {needsOtp ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <MailCheck className="w-5 h-5" />
              Verify your email to continue
            </CardTitle>
            <CardDescription>
              This form requires a 6-digit verification code sent to your email address.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!codeSent ? (
              <form onSubmit={handleSendOtp} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="otp-email">Email address</Label>
                  <Input
                    id="otp-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
                {otpError && <p className="text-sm text-destructive">{otpError}</p>}
                <Button type="submit" disabled={otpLoading}>
                  {otpLoading ? "Sending code..." : "Send verification code"}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  We sent a 6-digit code to <span className="font-medium text-foreground">{email}</span>.
                </p>
                <div className="space-y-2">
                  <Label htmlFor="otp-code">6-digit code</Label>
                  <Input
                    id="otp-code"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="123456"
                  />
                </div>
                {otpError && <p className="text-sm text-destructive">{otpError}</p>}
                <div className="flex items-center gap-2">
                  <Button type="submit" disabled={otpLoading || code.length !== 6}>
                    {otpLoading ? "Verifying..." : "Verify & Continue"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setCodeSent(false);
                      setCode("");
                      setOtpError("");
                    }}
                  >
                    Change email
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      ) : (
        <PageRenderer
          schema={form.schema}
          formId={form.id}
          otpVerificationToken={otpToken}
        />
      )}
    </motion.div>
  );
}
