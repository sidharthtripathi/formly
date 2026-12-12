"use client";

import { useId } from "react";
import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor,
  useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { FieldOption } from "@formly/shared/types/form-schema";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

function RankingItem({ option, index, disabled }: {
  option: FieldOption;
  index: number;
  disabled?: boolean;
}) {
  const { attributes, listeners, setActivatorNodeRef, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: option.id, disabled });

  return (
    <li ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "flex min-w-0 items-center gap-3 rounded-md border bg-card px-2.5 py-1.5",
        isDragging && "relative z-10 border-ring shadow-md",
      )}>
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-medium text-primary-foreground">
        {index + 1}
      </span>
      <span className="min-w-0 flex-1 break-words text-sm">{option.label}</span>
      <button
        {...attributes}
        {...listeners}
        ref={setActivatorNodeRef}
        type="button"
        aria-label={`Reorder ${option.label}`}
        disabled={disabled}
        className="grid size-9 shrink-0 touch-none cursor-grab place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing disabled:cursor-default disabled:opacity-50"
      >
        <GripVertical aria-hidden className="size-4" />
      </button>
    </li>
  );
}

export function RankingInput({ label, options, value, onChange, disabled }: {
  label: string;
  options: FieldOption[];
  value?: string[];
  onChange?: (value: string[]) => void;
  disabled?: boolean;
}) {
  const contextId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const positions = new Map(value?.map((item, index) => [item, index]));
  const ranked = [...options].sort(
    (a, b) => (positions.get(a.value) ?? options.length) - (positions.get(b.value) ?? options.length),
  );
  const ids = ranked.map((option) => option.id);
  const getLabel = (id: string | number) => ranked.find((option) => option.id === id)?.label ?? "Option";

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id || disabled) return;
    const from = ranked.findIndex((option) => option.id === active.id);
    const to = ranked.findIndex((option) => option.id === over.id);
    if (from >= 0 && to >= 0) {
      onChange?.(arrayMove(ranked, from, to).map((option) => option.value));
    }
  }

  return (
    <DndContext id={contextId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}
      accessibility={{
        screenReaderInstructions: {
          draggable: "Press Space to pick up an option, use the arrow keys to move it, and press Space to drop it. Press Escape to cancel.",
        },
        announcements: {
          onDragStart: ({ active }) => `Picked up ${getLabel(active.id)}.`,
          onDragOver: ({ active, over }) => over
            ? `${getLabel(active.id)} is at position ${ranked.findIndex((option) => option.id === over.id) + 1}.`
            : undefined,
          onDragEnd: ({ active, over }) => over
            ? `Dropped ${getLabel(active.id)} at position ${ranked.findIndex((option) => option.id === over.id) + 1}.`
            : `Returned ${getLabel(active.id)} to its original position.`,
          onDragCancel: ({ active }) => `Reordering ${getLabel(active.id)} was cancelled.`,
        },
      }}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol aria-label={label} className="space-y-2" role="list">
          {ranked.map((option, index) => (
            <RankingItem key={option.id} option={option} index={index} disabled={disabled} />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
