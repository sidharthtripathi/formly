"use client";

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import { useFormStore } from "@/stores/formStore";
import { cn } from "@/lib/utils";

function PageTab({ id, title, active, canReorder, onSelect, onDelete }: {
  id: string;
  title: string;
  active: boolean;
  canReorder: boolean;
  onSelect: () => void;
  onDelete?: () => void;
}) {
  const { attributes, listeners, setActivatorNodeRef, setNodeRef, transform, transition, isDragging } =
    useSortable({ id, disabled: !canReorder });

  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("flex min-w-0 items-center gap-1 rounded-lg", isDragging && "relative z-20 bg-background opacity-80 shadow-md")}>
      {canReorder && (
        <button ref={setActivatorNodeRef} type="button" {...attributes} {...listeners}
          aria-label={`Reorder ${title}`} className="grid size-7 touch-none cursor-grab place-items-center rounded text-muted-foreground hover:bg-muted active:cursor-grabbing">
          <GripVertical aria-hidden className="size-4" />
        </button>
      )}
      <button type="button" onClick={onSelect} onPointerDown={(event) => listeners?.onPointerDown?.(event)} aria-pressed={active}
        className={cn("min-w-0 truncate rounded px-3 py-1.5 text-sm", active ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>
        {title}
      </button>
      {onDelete && (
        <button type="button" aria-label={`Delete ${title}`} onClick={onDelete}
          className="grid size-7 place-items-center rounded hover:bg-muted">
          <Trash2 aria-hidden className="size-3" />
        </button>
      )}
    </div>
  );
}

export function PageTabs({ pageIndex, onSelect, locked }: { pageIndex: number; onSelect: (index: number) => void; locked: boolean }) {
  const { schema, addPage, deletePage, movePage } = useFormStore();
  const pages = schema?.pages ?? [];
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function reorder({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = pages.findIndex((page) => page.id === active.id);
    const to = pages.findIndex((page) => page.id === over.id);
    if (from < 0 || to < 0) return;
    const selectedId = pages[pageIndex]?.id;
    const nextSelected = arrayMove(pages, from, to).findIndex((page) => page.id === selectedId);
    movePage(pages[from].id, to);
    if (nextSelected >= 0 && nextSelected !== pageIndex) onSelect(nextSelected);
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 border-b px-3 py-2 sm:px-4">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={reorder}>
        <SortableContext items={pages.map((page) => page.id)} strategy={rectSortingStrategy}>
          {pages.map((page, index) => {
            const title = `Page ${index + 1}`;
            return (
              <PageTab key={page.id} id={page.id} title={title} active={index === pageIndex}
                canReorder={!locked && pages.length > 1} onSelect={() => onSelect(index)}
                onDelete={!locked && pages.length > 1 && index === pageIndex ? () => {
                  if (!window.confirm(`Delete ${title} and its fields?`)) return;
                  deletePage(page.index);
                  onSelect(Math.max(0, index - 1));
                } : undefined} />
            );
          })}
        </SortableContext>
      </DndContext>
      {!locked && (
        <button type="button" onClick={() => { addPage(); onSelect(pages.length); }}
          className="flex items-center gap-1 rounded px-3 py-1.5 text-sm hover:bg-muted">
          <Plus aria-hidden className="size-4" /> Add Page
        </button>
      )}
    </div>
  );
}
