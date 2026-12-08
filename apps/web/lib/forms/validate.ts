import { z } from "zod";
import type { FormField, FormPage } from "@formly/shared/types/form-schema";
import { getPageJump, isFieldVisible, isInputField, validateField } from "./answers";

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

export function validateAnswers(schema: { fields: FormField[]; pages?: FormPage[] }, answers: unknown) {
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
    return { error: "Answers must be an object" } as const;
  }
  const record = answers as Record<string, unknown>;
  const fields = schema.fields.filter(isInputField);
  const ids = new Set(schema.fields.map((field) => field.id));
  if (Object.keys(record).some((id) => !ids.has(id))) {
    return { error: "The submission includes a field that is not on this form" } as const;
  }

  const accepted: Record<string, unknown> = {};
  const pages = schema.pages?.length ? schema.pages : [{ id: "default", index: 0 }];
  const visited = new Set<number>();
  for (let index = 0; index < pages.length; index++) {
    const page = pages[index];
    visited.add(page.index);
    const visible = schema.fields.filter(
      (field) => (field.pageIndex ?? 0) === page.index && isFieldVisible(field, record)
    );
    const target = getPageJump(visible, record);
    const targetIndex = target ? pages.findIndex((candidate) => candidate.id === target) : -1;
    if (targetIndex > index) index = targetIndex - 1;
  }
  for (const field of fields) {
    if (!visited.has(field.pageIndex ?? 0) || !isFieldVisible(field, record)) continue;
    const error = validateField(field, record);
    if (error) return { error } as const;
    if (Object.hasOwn(record, field.id)) {
      Object.defineProperty(accepted, field.id, { value: record[field.id], enumerable: true });
    }
  }
  return { answers: accepted } as const;
}
