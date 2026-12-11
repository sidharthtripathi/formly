"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { FormField } from "@formly/shared/types/form-schema";
import { cn } from "@/lib/utils";
import { GripVertical } from "lucide-react";

interface FieldCardProps {
  field: FormField;
  isSelected: boolean;
  onSelect: () => void;
}

const FIELD_TYPE_LABELS: Record<string, string> = {
  short_text: "Short Text",
  long_text: "Long Text",
  email: "Email",
  phone: "Phone",
  url: "URL",
  number: "Number",
  password: "Password",
  single_choice: "Single Choice",
  multiple_choice: "Multiple Choice",
  dropdown: "Dropdown",
  multi_select_dropdown: "Multi-Select",
  yes_no: "Yes/No",
  rating: "Rating",
  nps: "NPS",
  likert_scale: "Likert Scale",
  ranking: "Ranking",
  date: "Date",
  time: "Time",
  date_time: "Date & Time",
  date_range: "Date Range",
  file_upload: "File Upload",
  image_upload: "Image Upload",
  signature: "Signature",
  section_header: "Section Header",
  statement: "Statement",
  page_break: "Page Break",
  matrix: "Matrix",
  slider: "Slider",
  address: "Address",
  hidden_field: "Hidden",
  calculated_field: "Calculated",
};

export function FieldCard({ field, isSelected, onSelect }: FieldCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: field.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-2 rounded-lg border bg-card px-2 transition-colors hover:bg-muted/30",
        isSelected && "border-primary ring-1 ring-primary",
        isDragging && "opacity-50 shadow-lg"
      )}
    >
      <button
        type="button"
        className="grid size-9 shrink-0 cursor-grab touch-none place-items-center rounded text-muted-foreground hover:text-foreground active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="w-4 h-4" />
      </button>

      <button type="button" onClick={onSelect} aria-pressed={isSelected}
        className="min-w-0 flex-1 rounded px-1 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
        <div className="flex items-center gap-2">
          <span className="break-words font-medium text-sm [overflow-wrap:anywhere]">
            {field.label || "Untitled Field"}
          </span>
          {field.required && (
            <span className="text-xs text-destructive">*</span>
          )}
        </div>
        <span className="text-xs text-muted-foreground">
          {FIELD_TYPE_LABELS[field.type] || field.type}
        </span>
      </button>
    </div>
  );
}
