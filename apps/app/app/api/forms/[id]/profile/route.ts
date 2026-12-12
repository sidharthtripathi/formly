import { Prisma } from "@prisma/client";
import { generateText, Output } from "ai";
import { z } from "zod";
import type { FormSchema } from "@formly/shared/types/form-schema";
import { prisma } from "@/lib/db-server";
import { currentUser, json } from "@/lib/http";
import { loadFormAccess } from "@/lib/forms/access";
import { withModelFallback } from "@/lib/ai/router";

const profileOutput = z.object({
  domain: z.string().min(1).max(80),
  entityLabel: z.string().min(1).max(40),
  suggestedPrompts: z.array(z.string().min(1).max(160)).min(3).max(5),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);

  const { id } = await params;
  const { form, role } = await loadFormAccess(user.id, id);
  if (!form || !role) return json({ error: form ? "Forbidden" : "Form not found" }, form ? 403 : 404);

  const schema = form.schema as unknown as FormSchema;
  const fieldsSummary = (schema.fields ?? []).map((f) => ({
    id: f.id,
    type: f.type,
    label: f.label,
    options: f.options?.map((o) => o.label),
  }));

  const { output } = await withModelFallback((model) =>
    generateText({
      model,
      output: Output.object({ schema: profileOutput }),
      system:
        "Classify this form's domain (e.g., Customer Feedback / NPS, Event Registration, Job Application, SaaS Waitlist, Order / Intake), a plural entityLabel for respondents (e.g., attendees, customers, applicants), and 4 concise analytics starter questions tailored to the form's actual fields.",
      prompt: JSON.stringify({ title: form.title, fields: fieldsSummary }),
      abortSignal: AbortSignal.any([request.signal, AbortSignal.timeout(30000)]),
      maxOutputTokens: 600,
    })
  );

  await prisma.form.update({
    where: { id },
    data: { domainProfile: output as unknown as Prisma.InputJsonObject },
  });

  return json({ data: output });
}
