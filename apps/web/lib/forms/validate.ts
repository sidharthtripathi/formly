import { z } from "zod";
import type { FormField, FormPage } from "@formly/shared/types/form-schema";
import { validateVisibleFormAnswers } from "@formly/shared/utils";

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
        opensAt: z.string().datetime().optional(),
        closesAt: z.string().datetime().optional(),
      })
      .passthrough()
      .optional(),
    version: z.number().optional(),
  })
  .passthrough();

export function parseFormSchema(input: unknown) {
  return formSchemaInput.safeParse(input);
}

export function validateAnswers(
  schema: { fields: FormField[]; pages?: FormPage[] },
  answers: unknown,
  options?: { maxFileSizeMb?: number }
) {
  return validateVisibleFormAnswers(schema, answers, {
    maxFileSizeMb: options?.maxFileSizeMb ?? 25,
    allowBrowserFile: false,
  });
}
