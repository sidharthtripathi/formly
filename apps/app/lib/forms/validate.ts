import { z } from "zod";
import type { FormField, FormPage } from "@formly/shared/types/form-schema";
import { isFieldIncomplete, validateVisibleFormAnswers } from "@formly/shared/utils";
import { FIELD_MEDIA_ID, getFieldMediaMime } from "@/lib/forms/field-media";

const fieldMediaInput = z.object({
  id: z.string().regex(FIELD_MEDIA_ID).refine((id) => !!getFieldMediaMime(id)),
  fileName: z.string().min(1).max(180),
  alt: z.string().max(300).optional(),
});
const pageBannerInput = fieldMediaInput.refine((media) => getFieldMediaMime(media.id)?.startsWith("image/"), "Choose an image for the page banner.");

const fieldSchema = z
  .object({
    id: z.string().min(1).max(80),
    type: z.string().min(1).max(40),
    label: z.string().max(300),
    required: z.boolean().optional(),
    pageIndex: z.number().int().optional(),
    order: z.number().int().optional(),
    media: z.union([z.array(fieldMediaInput), fieldMediaInput]).optional(),
  })
  .passthrough();

export const formSchemaInput = z
  .object({
    id: z.string().optional(),
    title: z.string().min(1).max(200),
    description: z.string().max(4000).optional(),
    pages: z.array(z.object({
      id: z.string(),
      index: z.number(),
      title: z.string().max(200).optional(),
      description: z.string().max(4000).optional(),
      showHeader: z.boolean().optional(),
      banner: pageBannerInput.optional(),
      header: z.object({
        title: z.string().max(200).optional(),
        description: z.string().max(4000).optional(),
        showDescription: z.boolean().optional(),
        banner: pageBannerInput.optional(),
      }).optional(),
    }).passthrough()).max(50).optional(),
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

export function validatePublishingFields(fields: { type: string; label: string; options?: unknown }[], acknowledgeEmptyChoices = false) {
  const field = fields.find((field) => isFieldIncomplete(field) && (!acknowledgeEmptyChoices || !field.label.trim()));
  if (!field) return null;
  return field.label.trim()
    ? `Add at least one option to “${field.label}” before publishing.`
    : "Add a title to each question or confirm publishing with untitled questions hidden.";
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
