"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Plus, GripVertical, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FieldOption } from "@formly/shared/types/form-schema";
import { CHOICE_LABEL_CLASS, CHOICE_ROW_CLASS } from "@/components/builder/shared/FieldRenderer";
import { InlineText } from "./InlineText";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

interface OptionsEditorProps {
  options: FieldOption[];
  onChange: (options: FieldOption[]) => void;
  kind: "radio" | "checkbox" | "rank" | "dropdown";
}

function SortableOption({
  option,
  index,
  kind,
  onUpdate,
  onDelete,
}: {
  option: FieldOption;
  index: number;
  kind: OptionsEditorProps["kind"];
  onUpdate: (label: string) => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: option.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "group/option",
        CHOICE_ROW_CLASS,
        isDragging && "opacity-50"
      )}
    >
      {(kind === "radio" || kind === "checkbox") && (
        <input inert type={kind} className={cn("size-4 shrink-0", kind === "checkbox" && "rounded")} />
      )}
      {kind === "rank" && <span aria-hidden className="w-4 shrink-0 text-center text-xs text-muted-foreground">{index + 1}</span>}
      <InlineText
        id={`form-option-${option.id}`}
        aria-label={`Option ${index + 1}`}
        value={option.label}
        onChange={(event) => onUpdate(event.target.value)}
        onBlur={(event) => { if (!event.currentTarget.value.trim()) onUpdate(`Option ${index + 1}`); }}
        placeholder="Option label"
        className={CHOICE_LABEL_CLASS}
      />
      <div className="absolute right-1 -top-3 z-10 flex items-center rounded-md border bg-background opacity-0 group-hover/option:opacity-100 group-focus-within/option:opacity-100">
        <button type="button" aria-label={`Reorder option ${index + 1}`}
          className="grid size-7 touch-none cursor-grab place-items-center text-muted-foreground active:cursor-grabbing"
          {...attributes} {...listeners}>
          <GripVertical className="size-4" />
        </button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove option ${index + 1}`}
          onClick={onDelete} className="text-muted-foreground hover:text-destructive">
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export function OptionsEditor({ options, onChange, kind }: OptionsEditorProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const addOption = () => {
    let number = options.length + 1;
    const values = new Set(options.map((option) => option.value));
    while (values.has(`option_${number}`)) number++;
    const id = crypto.randomUUID();
    onChange([...options, { id, label: `Option ${number}`, value: `option_${number}` }]);
    requestAnimationFrame(() => {
      const input = listRef.current?.querySelector<HTMLTextAreaElement>(`#form-option-${id}`);
      input?.focus();
      input?.select();
    });
  };

  const updateOption = (id: string, label: string) => {
    onChange(options.map((o) => (o.id === id ? { ...o, label } : o)));
  };

  const deleteOption = (id: string) => {
    onChange(options.filter((o) => o.id !== id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = options.findIndex((o) => o.id === active.id);
    const newIndex = options.findIndex((o) => o.id === over.id);

    const newOptions = [...options];
    const [moved] = newOptions.splice(oldIndex, 1);
    newOptions.splice(newIndex, 0, moved);
    onChange(newOptions);
  };

  return (
    <div ref={listRef} className="space-y-2">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={options.map((o) => o.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-2">
            {options.map((option, index) => (
              <SortableOption
                key={option.id}
                option={option}
                index={index}
                kind={kind}
                onUpdate={(label) => updateOption(option.id, label)}
                onDelete={() => deleteOption(option.id)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      {/* Focus the new input after insertion so selecting another card cannot shift the button before click. */}
      <Button type="button" variant="ghost" size="sm" onMouseDown={(event) => event.preventDefault()} onClick={addOption}>
        <Plus className="w-4 h-4 mr-1" />
        Add Option
      </Button>
    </div>
  );
}
