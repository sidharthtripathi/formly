import { z } from "zod";

const fieldSchema = z
  .object({
    id: z.string().min(1).max(80),
    type: z.string().min(1).max(40),
    label: z.string().min(1).max(300),
    required: z.boolean().optional(),
    pageIndex: z.number().int().optional(),
    order: z.number().int().optional(),
  })
  .passthrough();

export const formSchemaInput = z
  .object({
    id: z.string().optional(),
    title: z.string().min(1).max(200),
    description: z.string().max(4000).optional(),
    pages: z.array(z.object({ id: z.string(), index: z.number() }).passthrough()).max(50).optional(),
    fields: z.array(fieldSchema).max(300),
    settings: z
      .object({
        showProgressBar: z.boolean().optional(),
        allowMultipleSubmissions: z.boolean().optional(),
        successMessage: z.string().max(500).optional(),
      })
      .passthrough()
      .optional(),
    version: z.number().optional(),
  })
  .passthrough();

export function parseFormSchema(input: unknown) {
  return formSchemaInput.safeParse(input);
}

export function validateAnswers(schema: { fields?: Array<{ id: string; label: string; required?: boolean }> }, answers: unknown) {
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
    return "Answers must be an object";
  }
  const record = answers as Record<string, unknown>;
  const fields = schema.fields ?? [];
  const ids = new Set(fields.map((field) => field.id));
  for (const key of Object.keys(record)) {
    if (!ids.has(key)) return "The submission includes a field that is not on this form";
  }
  for (const field of fields) {
    if (!field.required) continue;
    const value = record[field.id];
    if (value === undefined || value === null || value === "") {
      return `${field.label} is required`;
    }
  }
  return null;
}
