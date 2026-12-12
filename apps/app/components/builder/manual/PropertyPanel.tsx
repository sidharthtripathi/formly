"use client";

import { useFormStore } from "@/stores/formStore";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ConditionRuleEditor } from "./ConditionRuleEditor";
import { FIELD_GROUPS } from "./AddFieldMenu";
import { Trash2 } from "lucide-react";
import type { FieldType } from "@formly/shared/types/form-schema";
import { getChoiceOptions, getMaxSelections, isInputField } from "@formly/shared/utils";
import { OptionsEditor } from "./OptionsEditor";
import { FieldMediaEditor } from "./FieldMediaEditor";
import { getFieldMediaItems } from "@/lib/forms/field-media";

const FIELD_TYPES = FIELD_GROUPS.flatMap((group) => group.fields);
const BASE_TYPES: Partial<Record<FieldType, FieldType>> = {
  long_text: "short_text",
  dropdown: "single_choice",
  multi_select_dropdown: "multiple_choice",
  date_range: "date",
};
const END_LABELS: Partial<Record<FieldType, string>> = {
  date: "Include end date",
  time: "Include end time",
  date_time: "Include end date and time",
};
const selectClass = "h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
const LEGACY_FIELD_LABELS: Partial<Record<FieldType, string>> = {
  password: "Legacy password field",
  nps: "Legacy NPS field",
  likert_scale: "Legacy Likert Scale field",
  signature: "Legacy Signature field",
  ranking: "Ranking",
  section_header: "Section Header",
  statement: "Statement",
  page_break: "Page Break",
  matrix: "Matrix",
  slider: "Slider",
  hidden_field: "Hidden Field",
  calculated_field: "Calculated Field",
};

interface PropertyPanelProps {
  fieldId: string;
}

export function PropertyPanel({ fieldId }: PropertyPanelProps) {
  const { schema, updateField, deleteField } = useFormStore();
  const field = schema?.fields.find((f) => f.id === fieldId);

  if (!field) return null;

  const hasSlider = field.type === "slider";
  const hasFileValidation = ["file_upload", "image_upload"].includes(field.type);
  const hasLengthValidation = ["short_text", "long_text"].includes(field.type);
  const baseType = BASE_TYPES[field.type] ?? field.type;
  const isMultiple = baseType === "multiple_choice";
  const isChoice = isMultiple || baseType === "single_choice";
  const isDropdown = field.type === "dropdown" || field.type === "multi_select_dropdown";
  const optionCount = getChoiceOptions(field)?.length ?? 0;
  const endLabel = END_LABELS[baseType];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="min-w-0 break-words font-semibold">{field.label.trim() || "Question title"}</h3>
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive hover:bg-destructive/10"
          onClick={() => deleteField(fieldId)}
        >
          <Trash2 className="w-4 h-4 mr-1" />
          Delete
        </Button>
      </div>

      {/* Field Type */}
      <div className="space-y-2">
        <label htmlFor="field-type" className="text-sm font-medium">Field type</label>
        <select id="field-type"
          value={baseType}
          onChange={(e) => updateField(fieldId, { type: e.target.value as FieldType })}
          className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          {LEGACY_FIELD_LABELS[field.type] && (
            <option value={field.type} disabled>{LEGACY_FIELD_LABELS[field.type]}</option>
          )}
          {FIELD_TYPES.map((t) => (
            <option key={t.type} value={t.type}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      {/* Required */}
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          id="required"
          checked={field.required}
          onChange={(e) => updateField(fieldId, { required: e.target.checked })}
          className="w-4 h-4 rounded"
        />
        <label htmlFor="required" className="text-sm font-medium">Required</label>
      </div>

      {field.type !== "statement" && field.type !== "hidden_field" && field.type !== "page_break" && (
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="size-4"
            checked={field.showDescription ?? Boolean(field.helpText?.trim())}
            onChange={(event) => updateField(fieldId, { showDescription: event.target.checked })} />
          Show description
        </label>
      )}
      {isInputField(field) && <FieldMediaEditor onAdd={(media) => {
        const current = useFormStore.getState().schema?.fields.find((item) => item.id === fieldId);
        if (current) updateField(fieldId, { media: [...getFieldMediaItems(current.media), media] });
      }} />}
      {hasLengthValidation && (
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="size-4" checked={field.type === "long_text"}
            onChange={(event) => updateField(fieldId, { type: event.target.checked ? "long_text" : "short_text" })} />
          Long text
        </label>
      )}
      {isChoice && (
        <div className="space-y-2">
          <label htmlFor="choice-display" className="text-sm font-medium">Show options as</label>
          <select id="choice-display" className={selectClass} value={isDropdown ? "dropdown" : "list"}
            onChange={(event) => updateField(fieldId, {
              type: event.target.value === "dropdown"
                ? (isMultiple ? "multi_select_dropdown" : "dropdown")
                : (isMultiple ? "multiple_choice" : "single_choice"),
            })}>
            <option value="list">{isMultiple ? "Checkboxes" : "Radio buttons"}</option>
            <option value="dropdown">Dropdown</option>
          </select>
        </div>
      )}
      {isMultiple && optionCount > 0 && (
        <div className="space-y-2">
          <label htmlFor="max-selections" className="text-sm font-medium">Maximum selections</label>
          <select id="max-selections" className={selectClass}
            value={field.maxSelections === undefined ? "" : getMaxSelections(field, optionCount)}
            onChange={(event) => updateField(fieldId, { maxSelections: event.target.value ? Number(event.target.value) : undefined })}>
            <option value="">All options</option>
            {Array.from({ length: optionCount }, (_, index) => (
              <option key={index + 1} value={index + 1}>{index + 1}</option>
            ))}
          </select>
        </div>
      )}
      {isDropdown && (
        <div className="space-y-2">
          <label htmlFor="dropdown-placeholder" className="text-sm font-medium">Answer placeholder</label>
          <Input id="dropdown-placeholder" value={field.placeholder ?? ""}
            placeholder={isMultiple ? "Select options" : "Select an option"}
            onChange={(event) => updateField(fieldId, { placeholder: event.target.value })} />
          <OptionsEditor options={field.options ?? []} kind="dropdown" onChange={(options) => updateField(fieldId, { options })} />
        </div>
      )}
      {endLabel && (
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="size-4"
            checked={field.type === "date_range" || Boolean(field.includeEnd)}
            onChange={(event) => updateField(fieldId, { type: baseType, includeEnd: event.target.checked })} />
          {endLabel}
        </label>
      )}

      {/* Rating Max */}
      {field.type === "rating" && (
        <div className="space-y-2">
          <label className="text-sm font-medium">Max Rating</label>
          <select
            value={field.ratingMax || 5}
            onChange={(e) => updateField(fieldId, { ratingMax: Number(e.target.value) })}
            className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value={5}>5 Stars</option>
            <option value={10}>10 Stars</option>
          </select>
        </div>
      )}

      {/* Slider Min/Max */}
      {hasSlider && (
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-2">
            <label className="text-sm font-medium">Min</label>
            <Input
              type="number"
              value={field.sliderMin ?? 0}
              onChange={(e) => updateField(fieldId, { sliderMin: Number(e.target.value) })}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Max</label>
            <Input
              type="number"
              value={field.sliderMax ?? 100}
              onChange={(e) => updateField(fieldId, { sliderMax: Number(e.target.value) })}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Step</label>
            <Input
              type="number"
              value={field.sliderStep ?? 1}
              onChange={(e) => updateField(fieldId, { sliderStep: Number(e.target.value) })}
            />
          </div>
        </div>
      )}

      {/* File Validation */}
      {hasFileValidation && (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-2">
            <label className="text-sm font-medium">Max Size (MB)</label>
            <Input
              type="number"
              value={field.validation?.maxFileSizeMb ?? 10}
              onChange={(e) => updateField(fieldId, {
                validation: { ...field.validation, maxFileSizeMb: Number(e.target.value) }
              })}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Allowed Types</label>
            <Input
              value={(field.validation?.allowedFileTypes || []).join(", ")}
              onChange={(e) => updateField(fieldId, {
                validation: { ...field.validation, allowedFileTypes: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) }
              })}
              placeholder=".pdf, .png, .jpg"
            />
          </div>
        </div>
      )}

      {/* Text Length Validation */}
      {hasLengthValidation && (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-2">
            <label className="text-sm font-medium">Min Length</label>
            <Input
              type="number"
              value={field.validation?.minLength ?? ""}
              onChange={(e) => updateField(fieldId, {
                validation: { ...field.validation, minLength: e.target.value ? Number(e.target.value) : undefined }
              })}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Max Length</label>
            <Input
              type="number"
              value={field.validation?.maxLength ?? ""}
              onChange={(e) => updateField(fieldId, {
                validation: { ...field.validation, maxLength: e.target.value ? Number(e.target.value) : undefined }
              })}
            />
          </div>
        </div>
      )}

      {/* Hidden Field Default Value */}
      {field.type === "hidden_field" && (
        <div className="space-y-2">
          <label className="text-sm font-medium">Default Value</label>
          <Input
            value={field.hiddenDefaultValue || ""}
            onChange={(e) => updateField(fieldId, { hiddenDefaultValue: e.target.value })}
            placeholder="{{url_param}} for URL parameter"
          />
        </div>
      )}

      {/* Conditional Logic */}
      <ConditionRuleEditor
        fieldId={fieldId}
        conditions={field.conditions || []}
        schema={schema!}
        onChange={(conditions) => updateField(fieldId, { conditions })}
      />
    </div>
  );
}
