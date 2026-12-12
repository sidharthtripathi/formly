"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Settings2, Plus, X } from "lucide-react";
import type { FieldType, FormField } from "@formly/shared/types/form-schema";
import { FIELD_PLACEHOLDERS, FieldRenderer, QUESTION_DESCRIPTION_CLASS, QUESTION_TITLE_CLASS } from "@/components/builder/shared/FieldRenderer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useFormStore } from "@/stores/formStore";
import { OptionsEditor } from "./OptionsEditor";
import { InlineText } from "./InlineText";
import { getFieldMediaItems } from "@/lib/forms/field-media";

interface FieldCardProps {
  field: FormField;
  isSelected: boolean;
  locked: boolean;
  onSelect: () => void;
  onOpenSettings: () => void;
}

const optionStyles: Partial<Record<FieldType, "radio" | "checkbox" | "rank">> = {
  single_choice: "radio",
  multiple_choice: "checkbox",
  ranking: "rank",
};
const descriptionPlaceholder = "Add a question description";
const titlePlaceholder = "Question title";

export function FieldCard({ field, isSelected, locked, onSelect, onOpenSettings }: FieldCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: field.id, disabled: locked });
  const updateField = useFormStore((state) => state.updateField);
  const style = { transform: CSS.Transform.toString(transform), transition };
  const isDropdown = field.type === "dropdown" || field.type === "multi_select_dropdown";
  const placeholder = isDropdown ? undefined : FIELD_PLACEHOLDERS[field.type];
  const optionStyle = optionStyles[field.type];
  const PlaceholderInput = field.type === "long_text" || field.type === "signature" ? Textarea : Input;
  const statementUsesHelpText = field.type === "statement" && !!field.helpText;
  const contentId = `field-content-${field.id}`;
  const canHaveHelpText = field.type !== "statement" && field.type !== "hidden_field" && field.type !== "page_break";
  const showDescription = canHaveHelpText && (field.showDescription ?? Boolean(field.helpText?.trim()));
  const label = field.label.trim() ? field.label : "Untitled question";

  function removeMedia(id: string) {
    const current = useFormStore.getState().schema?.fields.find((item) => item.id === field.id);
    if (!current) return;
    const media = getFieldMediaItems(current.media).filter((item) => item.id !== id);
    updateField(field.id, { media: media.length ? media : undefined });
  }

  function updateMatrix(axis: "row" | "column", index: number, next: string | null) {
    const key = axis === "row" ? "matrixRows" : "matrixColumns";
    const labels = [...(field[key] ?? [])];
    if (next === null) labels.splice(index, 1);
    else labels[index] = next;
    updateField(field.id, { [key]: labels });
  }

  const labelEditor = field.type === "statement" ? (
    <InlineText id={contentId} aria-label="Statement text" maxLength={statementUsesHelpText ? 4000 : 300}
      className={QUESTION_DESCRIPTION_CLASS}
      value={statementUsesHelpText ? field.helpText ?? "" : field.label}
      onChange={(event) => updateField(field.id, statementUsesHelpText
        ? { helpText: event.target.value }
        : { label: event.target.value })}
      onBlur={(event) => { if (!event.currentTarget.value.trim()) updateField(field.id, { label: "Statement", helpText: "" }); }}
      placeholder="Statement text" />
  ) : (
    <div className="flex items-start gap-1">
      <InlineText id={contentId} aria-label="Question title" maxLength={300} value={field.label}
        onChange={(event) => updateField(field.id, { label: event.target.value.replace(/[\r\n]+/g, " ") })}
        onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault(); }}
        placeholder={titlePlaceholder}
        className={QUESTION_TITLE_CLASS} />
      {field.required && canHaveHelpText && <span aria-label="Required" className="text-destructive text-lg">*</span>}
    </div>
  );

  const response = optionStyle || placeholder ? (
    <div className="space-y-2">
      {placeholder && (
        <PlaceholderInput
          aria-label="Answer placeholder"
          disabled={locked}
          value={field.placeholder ?? ""}
          onChange={(event) => updateField(field.id, { placeholder: event.target.value })}
          placeholder={placeholder}
          className={cn(
            "text-muted-foreground focus-visible:border-input focus-visible:ring-0",
            field.type === "long_text" && "min-h-[100px] resize-none",
            field.type === "signature" && "min-h-[100px] font-serif text-lg",
          )}
        />
      )}
      {optionStyle && !locked && (
        <OptionsEditor options={field.options ?? []} kind={optionStyle} onChange={(options) => updateField(field.id, { options })} />
      )}
    </div>
  ) : undefined;

  return (
    <article ref={setNodeRef} style={style} aria-label={label} id={`field-card-${field.id}`}
      className={cn(
        "group relative scroll-mt-28 rounded-2xl border bg-card p-4 transition-colors sm:p-6 dark:bg-muted/50",
        "border-sky-700/25 dark:border-sky-700/45",
        isDragging && "relative z-20 opacity-70 shadow-md",
      )}>
      {!locked && !isSelected && (
        <button type="button" className="absolute inset-0 z-10 cursor-text rounded-2xl"
          aria-label={`Edit ${label}`} onClick={() => {
            onSelect();
            requestAnimationFrame(() => document.getElementById(contentId)?.focus({ preventScroll: true }));
          }} />
      )}
      {!locked && <div className={cn("absolute -top-4 right-1 z-20 flex items-center gap-1 rounded-md border bg-background",
        !isSelected && "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100")}>
        <button type="button" {...attributes} {...listeners} aria-label={`Reorder ${label}`}
          className="grid size-8 touch-none place-items-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing disabled:opacity-40"
          disabled={locked}>
          <GripVertical aria-hidden className="size-4" />
        </button>
        <Button type="button" variant="ghost" size="icon-sm" disabled={locked}
          aria-label={`Settings for ${label}`} onClick={onOpenSettings}>
          <Settings2 aria-hidden />
        </Button>
      </div>}

      {field.type === "hidden_field" || field.type === "page_break" ? (
        <div className="space-y-2">
          {isSelected && !locked ? labelEditor : (
            <p className={cn("text-lg font-semibold", !field.label.trim() && "text-muted-foreground")}>
              {field.label.trim() ? field.label : titlePlaceholder}
            </p>
          )}
          <p className="px-2 text-sm text-muted-foreground">
            {field.type === "hidden_field" ? "Hidden from respondents" : "Page break"}
          </p>
        </div>
      ) : !isSelected || locked ? (
        <div>
          <FieldRenderer field={field} titlePlaceholder={titlePlaceholder} readOnly onRemoveMedia={!locked ? removeMedia : undefined}
            descriptionPlaceholder={!locked && showDescription ? descriptionPlaceholder : undefined} />
          {!locked && (optionStyle === "radio" || optionStyle === "checkbox") && (
            <div className="mt-2 h-7" />
          )}
        </div>
      ) : (
        <FieldRenderer field={field} disabled={field.type === "matrix"} onRemoveMedia={removeMedia} authoring={{
          label: labelEditor,
          response,
          helpText: showDescription ? (
            <InlineText aria-label="Question description"
              value={field.helpText ?? ""}
              onChange={(event) => updateField(field.id, { helpText: event.target.value })}
              placeholder={descriptionPlaceholder}
              className={QUESTION_DESCRIPTION_CLASS} />
          ) : undefined,
          matrixLabel: field.type === "matrix" ? (axis, text, index) => (
            <div className="flex items-center gap-0.5">
              <Input aria-label={`Matrix ${axis} ${index + 1}`} disabled={locked} value={text}
                onChange={(event) => updateMatrix(axis, index, event.target.value)}
                onBlur={(event) => { if (!event.currentTarget.value.trim()) updateMatrix(axis, index, `${axis === "row" ? "Row" : "Column"} ${index + 1}`); }}
                className="h-7 min-w-0 border-transparent px-1 shadow-none" />
              <Button type="button" variant="ghost" size="icon-xs" disabled={locked}
                aria-label={`Remove matrix ${axis} ${index + 1}`} onClick={() => updateMatrix(axis, index, null)}><X /></Button>
            </div>
          ) : undefined,
        }} />
      )}
      {field.type === "matrix" && isSelected && !locked && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => {
            const index = field.matrixRows?.length ?? 0;
            updateMatrix("row", index, `Row ${index + 1}`);
          }}><Plus /> Add row</Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => {
            const index = field.matrixColumns?.length ?? 0;
            updateMatrix("column", index, `Column ${index + 1}`);
          }}><Plus /> Add column</Button>
        </div>
      )}
    </article>
  );
}
