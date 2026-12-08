import type { ConditionalRule, FormField } from "@formly/shared/types/form-schema";

function matchesCondition(rule: ConditionalRule, answers: Record<string, unknown>): boolean {
    const fieldValue = answers[rule.fieldId];
    let matches = false;

    switch (rule.operator) {
      case "equals":
        matches = String(fieldValue) === String(rule.value);
        break;
      case "not_equals":
        matches = String(fieldValue) !== String(rule.value);
        break;
      case "contains":
        matches = String(fieldValue).includes(String(rule.value));
        break;
      case "greater_than":
        matches = Number(fieldValue) > Number(rule.value);
        break;
      case "less_than":
        matches = Number(fieldValue) < Number(rule.value);
        break;
      case "is_empty":
        matches = fieldValue === undefined || fieldValue === null || fieldValue === "";
        break;
      case "is_not_empty":
        matches = fieldValue !== undefined && fieldValue !== null && fieldValue !== "";
        break;
    }

    return matches;
}

export function isInputField(field: FormField) {
  return !["page_break", "section_header", "statement", "hidden_field", "calculated_field"].includes(field.type);
}

export function isFieldVisible(field: FormField, answers: Record<string, unknown>) {
  return (field.conditions ?? []).every((rule) => {
    if (rule.action === "hide") return !matchesCondition(rule, answers);
    if (rule.action === "show" || !rule.action) return matchesCondition(rule, answers);
    return true;
  });
}

export function validateField(field: FormField, answers: Record<string, unknown>) {
  const value = answers[field.id];
  const required = field.required || field.conditions?.some(
    (rule) => rule.action === "require" && matchesCondition(rule, answers)
  );
  const empty = value == null || (typeof value === "string" && !value.trim()) ||
    (Array.isArray(value) && value.length === 0);
  if (empty) return required ? `${field.label} is required` : null;

  const invalid = `Enter a valid answer for ${field.label}`;
  const options = field.options ?? [];
  const isOption = (item: unknown) =>
    typeof item === "string" && (!options.length || options.some((option) => option.value === item));
  const isTextRecord = (item: unknown) =>
    typeof item === "object" && item !== null && !Array.isArray(item) &&
    Object.values(item).every((entry) => typeof entry === "string");

  switch (field.type) {
    case "yes_no":
      return typeof value === "boolean" ? null : invalid;
    case "rating":
    case "nps":
    case "number":
    case "likert_scale":
    case "slider": {
      if (typeof value !== "number" || !Number.isFinite(value)) return invalid;
      const min = field.validation?.min ?? (field.type === "rating" ? 1 : field.type === "nps" ? 0 : field.sliderMin);
      const max = field.validation?.max ?? (field.type === "rating" ? field.ratingMax ?? 5 : field.type === "nps" ? 10 : field.sliderMax);
      return (min !== undefined && value < min) || (max !== undefined && value > max) ? invalid : null;
    }
    case "single_choice":
    case "dropdown":
      return isOption(value) ? null : invalid;
    case "multiple_choice":
    case "multi_select_dropdown":
    case "ranking":
      return Array.isArray(value) && value.every(isOption) && new Set(value).size === value.length ? null : invalid;
    case "address":
    case "matrix":
      return isTextRecord(value) ? null : invalid;
    case "date_range":
      return isTextRecord(value) &&
        typeof (value as Record<string, unknown>).start === "string" &&
        typeof (value as Record<string, unknown>).end === "string" ? null : invalid;
    case "file_upload":
    case "image_upload":
      return (typeof File !== "undefined" && value instanceof File) ||
        (typeof value === "string" && value.startsWith("/api/uploads/")) ? null : invalid;
  }
  if (typeof value !== "string") return invalid;
  if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return invalid;
  if (field.type === "url" && !/^https?:\/\/\S+$/.test(value)) return invalid;
  if (field.type === "phone" && !/^[+\d\s()-]+$/.test(value)) return invalid;
  const { minLength, maxLength } = field.validation ?? {};
  return (minLength !== undefined && value.length < minLength) ||
    (maxLength !== undefined && value.length > maxLength) ? invalid : null;
}

export function getPageJump(fields: FormField[], answers: Record<string, unknown>) {
  for (const field of fields) {
    const rule = field.conditions?.find(
      (item) => item.action === "jump_to_page" && matchesCondition(item, answers)
    );
    if (rule) return rule.targetId;
  }
}
