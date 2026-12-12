import { generateText, Output } from "ai";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { FormSchema, FormField } from "@formly/shared/types/form-schema";
import { FORM_AI_MAX_OUTPUT_TOKENS, withModelFallback } from "./router";

const fieldTypes = [
  "short_text", "long_text", "email", "phone", "url", "number", "single_choice",
  "multiple_choice", "dropdown", "multi_select_dropdown", "yes_no", "rating",
  "ranking", "date", "time", "date_time", "date_range",
  "section_header", "statement", "matrix", "slider", "address",
] as const;

const field = z.object({
  key: z.string(),
  type: z.enum(fieldTypes),
  label: z.string().trim().min(1).max(300),
  required: z.boolean(),
  pageIndex: z.number().int().min(0),
  options: z.array(z.string().trim().min(1).max(100)).max(30),
});
const condition = z.object({ sourceKey: z.string(), targetKey: z.string(), equals: z.string() });
export const draftOutput = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(4000),
  pages: z.array(z.string().max(200)).min(1).max(20),
  fields: z.array(field).min(1).max(100),
  conditions: z.array(condition).max(100),
});
export const editOutput = z.object({
  title: z.string().trim().min(1).max(200).nullable(),
  description: z.string().max(4000).nullable(),
  addPages: z.array(z.string().max(200)).max(10),
  addFields: z.array(field).max(40),
  updateLabels: z.array(z.object({ id: z.string(), label: z.string().trim().min(1).max(300) })).max(40),
  updateRequired: z.array(z.object({ id: z.string(), required: z.boolean() })).max(40),
  updateOptions: z.array(z.object({ id: z.string(), options: field.shape.options })).max(40),
  removeFields: z.array(z.string()).max(40),
  conditions: z.array(condition).max(100),
});

function optionsFromLabels(labels: string[]) {
  return [...new Set(labels)].map((label) => ({ id: randomUUID(), label, value: label }));
}

function addFields(schema: FormSchema, entries: z.infer<typeof field>[], rules: z.infer<typeof condition>[]) {
  const ids = new Map(schema.fields.map((item) => [item.id, item.id]));
  const existingKeys = new Set(ids.keys());
  for (const entry of entries) {
    if (ids.has(entry.key) || !schema.pages[entry.pageIndex]) throw new Error("Invalid generated field");
    const id = randomUUID();
    ids.set(entry.key, id);
    const order = schema.fields.filter((item) => item.pageIndex === entry.pageIndex).length;
    const options = optionsFromLabels(entry.options);
    if (["single_choice", "multiple_choice", "dropdown", "multi_select_dropdown", "ranking"].includes(entry.type) && options.length < 2) {
      throw new Error("A generated choice field needs at least two options");
    }
    schema.fields.push({
      id, pageIndex: entry.pageIndex, order, type: entry.type, label: entry.label,
      required: entry.required, ...(options.length ? { options } : {}),
    });
  }
  for (const rule of rules) {
    const source = ids.get(rule.sourceKey);
    const target = schema.fields.find((item) => item.id === ids.get(rule.targetKey));
    if (!source || !target || source === target.id) throw new Error("Invalid generated condition");
    if (existingKeys.has(rule.targetKey) && target.conditions?.some((entry) =>
      entry.fieldId === source && entry.operator === "equals" && entry.action === "show" && entry.value === rule.equals
    )) continue;
    target.conditions = [...(target.conditions ?? []), {
      fieldId: source, targetId: target.id, operator: "equals", action: "show", value: rule.equals,
    }];
  }
}

export async function generateForm(prompt: string, signal: AbortSignal): Promise<FormSchema> {
  const { output } = await withModelFallback((model) =>
    generateText({
      model,
      output: Output.object({ schema: draftOutput }),
      system: "Design a usable form for the request. Use distinct field keys, zero-based page indexes, and option labels only for choice fields. Conditions show a target field when the source equals the given answer. Use true or false strings for yes/no conditions.",
      prompt,
      abortSignal: signal,
      maxRetries: 0,
      maxOutputTokens: FORM_AI_MAX_OUTPUT_TOKENS,
    })
  );
  const schema: FormSchema = {
    id: randomUUID(), title: output.title, description: output.description, version: 1,
    pages: output.pages.map((title, index) => ({ id: randomUUID(), title, index })),
    fields: [],
    settings: { showProgressBar: true, allowMultipleSubmissions: false, successMessage: "Thank you for your response!" },
  };
  addFields(schema, output.fields, output.conditions);
  return schema;
}

export function buildEditSystemPrompt(selected: string[]): string {
  const base = "Edit the form using only the requested changes. Use existing IDs for updates and removals. For new fields use unique keys and zero-based page indexes. Set unchanged title and description to null. Use empty lists for operations that aren't needed. Remove a field only when explicitly requested. Select conditions by field ID or by new field key.";
  return selected.length
    ? `${base} Target ONLY the field IDs in selectedFieldIds: do not change the form title, description, pages, or any other fields (set title and description to null, and keep addPages and addFields empty).`
    : `${base} No field is selected, so apply the request across the entire form as needed.`;
}

export function applyEditPatch(
  current: FormSchema,
  output: z.infer<typeof editOutput>,
  selected: string[] = []
): FormSchema {
  const schema = structuredClone(current);
  if (!selected.length) {
    if (output.title !== null) schema.title = output.title;
    if (output.description !== null) schema.description = output.description;
  }
  const getField = (id: string): FormField => {
    const result = schema.fields.find((item) => item.id === id);
    if (!result || (selected.length && !selected.includes(id))) throw new Error("Invalid edit target");
    return result;
  };
  for (const entry of output.updateLabels) getField(entry.id).label = entry.label;
  for (const entry of output.updateRequired) getField(entry.id).required = entry.required;
  for (const entry of output.updateOptions) {
    const field = getField(entry.id);
    const options = optionsFromLabels(entry.options);
    if (options.length < 2) throw new Error("A choice field needs at least two options");
    field.options = options.map((option) => field.options?.find((previous) => previous.label === option.label) ?? option);
  }
  for (const id of output.removeFields) getField(id);
  schema.fields = schema.fields.filter((item) => !output.removeFields.includes(item.id));
  for (const item of schema.fields) {
    if (item.conditions) item.conditions = item.conditions.filter((rule) => !output.removeFields.includes(rule.fieldId));
  }
  if (selected.length) {
    if (output.addPages.length || output.addFields.length) throw new Error("Invalid edit target");
  } else {
    for (const title of output.addPages) schema.pages.push({ id: randomUUID(), index: schema.pages.length, title });
  }
  if (selected.length && output.conditions.some((rule) => schema.fields.some((item) =>
    item.id === rule.targetKey && !selected.includes(item.id)
  ))) throw new Error("Invalid condition target");
  addFields(schema, output.addFields, output.conditions);
  return schema;
}

export async function editForm(prompt: string, current: FormSchema, selected: string[], signal: AbortSignal) {
  const { output } = await withModelFallback((model) =>
    generateText({
      model,
      output: Output.object({ schema: editOutput }),
      system: buildEditSystemPrompt(selected),
      prompt: JSON.stringify({ request: prompt, selectedFieldIds: selected, current }),
      abortSignal: signal,
      maxRetries: 0,
      maxOutputTokens: FORM_AI_MAX_OUTPUT_TOKENS,
    })
  );
  return applyEditPatch(current, output, selected);
}
