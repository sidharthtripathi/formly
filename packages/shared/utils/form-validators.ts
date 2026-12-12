import { z } from "zod";
import type { ConditionalRule, FieldOption, FieldType, FormField, FormPage } from "../types/form-schema";

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneRegex = /^[+\d\s()-]+$/;
const urlRegex = /^https?:\/\/\S+$/;
const dateAnswer = z.string().date();
const timeAnswer = z.string().time();
const choiceFieldTypes = new Set(["single_choice", "multiple_choice", "dropdown", "multi_select_dropdown"]);
const choiceOptionSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1),
  value: z.string().trim().min(1),
});

export function getChoiceOptions(field: { type: string; options?: unknown }): FieldOption[] | undefined {
  if (!choiceFieldTypes.has(field.type)) return undefined;
  return Array.isArray(field.options)
    ? field.options.filter((option): option is FieldOption => choiceOptionSchema.safeParse(option).success)
    : [];
}

export function isChoiceFieldMissingOptions(field: { type: string; options?: unknown }): boolean {
  return getChoiceOptions(field)?.length === 0;
}

export function isFieldIncomplete(field: { type: string; label: string; options?: unknown }): boolean {
  return !field.label.trim() || isChoiceFieldMissingOptions(field);
}

export function getMaxSelections(field: Pick<FormField, "maxSelections">, optionCount: number): number {
  const max = field.maxSelections;
  return typeof max === "number" && Number.isInteger(max)
    ? Math.min(Math.max(1, max), optionCount)
    : optionCount;
}

export const uploadedFileMetaSchema = z.object({
  storageKey: z.string().min(1),
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive(),
});

export function matchesCondition(rule: ConditionalRule, answers: Record<string, unknown>): boolean {
  const fieldValue = answers[rule.fieldId];
  switch (rule.operator) {
    case "equals":
      return String(fieldValue) === String(rule.value);
    case "not_equals":
      return String(fieldValue) !== String(rule.value);
    case "contains":
      return String(fieldValue ?? "").includes(String(rule.value));
    case "greater_than":
      return Number(fieldValue) > Number(rule.value);
    case "less_than":
      return Number(fieldValue) < Number(rule.value);
    case "is_empty":
      return fieldValue === undefined || fieldValue === null || fieldValue === "";
    case "is_not_empty":
      return fieldValue !== undefined && fieldValue !== null && fieldValue !== "";
    default:
      return false;
  }
}

export function isInputField(field: FormField): boolean {
  return !["page_break", "section_header", "statement", "hidden_field", "calculated_field"].includes(field.type);
}

export function isFieldVisible(field: FormField, answers: Record<string, unknown>): boolean {
  if (isFieldIncomplete(field)) return false;
  return (field.conditions ?? []).every((rule) => {
    if (rule.action === "hide") return !matchesCondition(rule, answers);
    if (rule.action === "show" || !rule.action) return matchesCondition(rule, answers);
    return true;
  });
}

export function isFieldRequired(field: FormField, answers: Record<string, unknown>): boolean {
  return Boolean(
    field.required ||
      field.conditions?.some((rule) => rule.action === "require" && matchesCondition(rule, answers))
  );
}

export function getPageJump(fields: FormField[], answers: Record<string, unknown>): string | undefined {
  for (const field of fields) {
    const rule = field.conditions?.find(
      (item) => item.action === "jump_to_page" && matchesCondition(item, answers)
    );
    if (rule) return rule.targetId;
  }
  return undefined;
}

function isEmptyAnswer(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

/**
 * Compiles a single FormField into a Zod schema reflecting its type and validation rules.
 */
export function compileFieldZodSchema(
  field: FormField,
  options?: { maxFileSizeMb?: number; allowBrowserFile?: boolean }
): z.ZodTypeAny {
  const invalidMsg = `Enter a valid answer for ${field.label}`;
  const v = field.validation ?? {};
  const choiceValues = (getChoiceOptions(field) ?? field.options ?? []).map((o) => o.value);

  switch (field.type) {
    case "yes_no":
      return z.boolean({ invalid_type_error: invalidMsg });

    case "number":
    case "rating":
    case "nps":
    case "likert_scale":
    case "slider": {
      const min = v.min ?? (field.type === "rating" ? 1 : field.type === "nps" ? 0 : field.sliderMin);
      const max = v.max ?? (field.type === "rating" ? field.ratingMax ?? 5 : field.type === "nps" ? 10 : field.sliderMax);
      let num = z.number({ invalid_type_error: invalidMsg }).finite(invalidMsg);
      if (min !== undefined) num = num.min(min, `${field.label} must be at least ${min}`);
      if (max !== undefined) num = num.max(max, `${field.label} must be at most ${max}`);
      return num;
    }

    case "single_choice":
    case "dropdown": {
      const answer = z.string({ invalid_type_error: invalidMsg });
      return choiceValues.length ? answer.refine((val) => choiceValues.includes(val), invalidMsg) : answer;
    }

    case "multiple_choice":
    case "multi_select_dropdown":
    case "ranking": {
      const choices = z
        .array(z.string(), { invalid_type_error: invalidMsg })
        .refine(
          (arr) => new Set(arr).size === arr.length && (choiceValues.length === 0 || arr.every((val) => choiceValues.includes(val))),
          invalidMsg
        );
      if (field.type === "ranking" || choiceValues.length === 0) return choices;
      const max = getMaxSelections(field, choiceValues.length);
      return choices.refine((answers) => answers.length <= max, `Select up to ${max} options for ${field.label}`);
    }

    case "address":
    case "matrix":
      return z.record(z.string(), { invalid_type_error: invalidMsg });

    case "location":
      return z.object({
        latitude: z.number().finite().min(-90).max(90),
        longitude: z.number().finite().min(-180).max(180),
      }, { invalid_type_error: invalidMsg }).strict();

    case "date_range":
      return z.object({ start: z.string(), end: z.string() }, { invalid_type_error: invalidMsg });

    case "date":
    case "time":
    case "date_time": {
      const answer = z.string({ invalid_type_error: invalidMsg });
      if (!field.includeEnd) return answer;
      const validPart = (value: string) => {
        if (field.type === "date") return dateAnswer.safeParse(value).success;
        if (field.type === "time") return timeAnswer.safeParse(value).success;
        const parts = value.split("T");
        return parts.length === 2 && dateAnswer.safeParse(parts[0]).success && timeAnswer.safeParse(parts[1]).success;
      };
      const part = answer.refine(validPart, invalidMsg);
      return z.object({ start: part, end: part }, { invalid_type_error: invalidMsg })
        .refine(({ start, end }) => field.type === "time" || end >= start, `The end must be on or after the start for ${field.label}`);
    }

    case "file_upload":
    case "image_upload": {
      const maxMb = Math.min(v.maxFileSizeMb ?? options?.maxFileSizeMb ?? 25, options?.maxFileSizeMb ?? 25);
      const maxBytes = maxMb * 1024 * 1024;
      const allowedTypes = v.allowedFileTypes;

      const checkMeta = (mimeType: string, sizeBytes: number) => {
        if (sizeBytes > maxBytes) return false;
        if (allowedTypes && allowedTypes.length > 0) {
          return allowedTypes.some((allowed) =>
            allowed.endsWith("/*")
              ? mimeType.startsWith(allowed.slice(0, -1))
              : mimeType === allowed
          );
        }
        return true;
      };

      const fileMetaValidator = uploadedFileMetaSchema.refine(
        (m) => checkMeta(m.mimeType, m.sizeBytes),
        `File exceeds ${maxMb} MB or has an unsupported file type`
      );

      if (options?.allowBrowserFile && typeof File !== "undefined") {
        const browserFileValidator = z
          .instanceof(File)
          .refine((f) => checkMeta(f.type, f.size), `File exceeds ${maxMb} MB or has an unsupported file type`);
        return z.union([fileMetaValidator, browserFileValidator]);
      }
      return fileMetaValidator;
    }

    default: {
      let str = z.string({ invalid_type_error: invalidMsg });
      if (field.type === "email") str = str.regex(emailRegex, `Enter a valid email for ${field.label}`);
      if (field.type === "url") str = str.regex(urlRegex, `Enter a valid URL for ${field.label}`);
      if (field.type === "phone") str = str.regex(phoneRegex, `Enter a valid phone number for ${field.label}`);
      if (v.minLength !== undefined) str = str.min(v.minLength, `${field.label} must be at least ${v.minLength} characters`);
      if (v.maxLength !== undefined) str = str.max(v.maxLength, `${field.label} must be at most ${v.maxLength} characters`);
      if (v.pattern) {
        try {
          const customRegex = new RegExp(v.pattern);
          str = str.regex(customRegex, invalidMsg);
        } catch {
          // Ignore malformed regex patterns in field config
        }
      }
      return str;
    }
  }
}

export function validateCompiledField(
  field: FormField,
  answers: Record<string, unknown>,
  options?: { maxFileSizeMb?: number; allowBrowserFile?: boolean }
): string | null {
  const value = answers[field.id];
  const required = isFieldRequired(field, answers);
  if (isEmptyAnswer(value)) {
    return required ? `${field.label} is required` : null;
  }
  const schema = compileFieldZodSchema(field, options);
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    return parsed.error.issues[0]?.message ?? `Enter a valid answer for ${field.label}`;
  }
  return null;
}

export function validateVisibleFormAnswers(
  schema: { fields: FormField[]; pages?: FormPage[] },
  answers: unknown,
  options?: { maxFileSizeMb?: number; allowBrowserFile?: boolean }
): { answers: Record<string, unknown> } | { error: string; fieldErrors?: Record<string, string> } {
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
    return { error: "Answers must be an object" };
  }
  const submitted = answers as Record<string, unknown>;
  const fields = schema.fields.filter(isInputField);
  const ids = new Set(schema.fields.map((f) => f.id));
  if (Object.keys(submitted).some((id) => !ids.has(id))) {
    return { error: "The submission includes a field that is not on this form" };
  }
  const incompleteIds = new Set(schema.fields.filter(isFieldIncomplete).map((field) => field.id));
  const record = Object.fromEntries(Object.entries(submitted).filter(([id]) => !incompleteIds.has(id)));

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

  const accepted: Record<string, unknown> = {};
  const fieldErrors: Record<string, string> = {};
  for (const field of fields) {
    if (!visited.has(field.pageIndex ?? 0) || !isFieldVisible(field, record)) continue;
    const error = validateCompiledField(field, record, options);
    if (error) {
      fieldErrors[field.id] = error;
      continue;
    }
    if (Object.hasOwn(record, field.id) && !isEmptyAnswer(record[field.id])) {
      Object.defineProperty(accepted, field.id, { value: record[field.id], enumerable: true });
    }
  }

  const firstError = Object.values(fieldErrors)[0];
  if (firstError) {
    return { error: firstError, fieldErrors };
  }
  return { answers: accepted };
}

export function validateFieldValue(
  type: FieldType,
  value: unknown,
  required: boolean
): { valid: boolean; error?: string } {
  const dummyField: FormField = {
    id: "field",
    type,
    label: "Field",
    required,
    pageIndex: 0,
    order: 0,
  };
  const err = validateCompiledField(dummyField, { field: value }, { allowBrowserFile: true });
  return err ? { valid: false, error: err } : { valid: true };
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
