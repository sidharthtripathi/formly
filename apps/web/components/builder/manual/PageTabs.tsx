"use client";

import { useState } from "react";
import { useFormStore } from "@/stores/formStore";
import { Plus, Pencil, Trash2 } from "lucide-react";

export function PageTabs({ pageIndex, onSelect }: { pageIndex: number; onSelect: (index: number) => void }) {
  const { schema, addPage, deletePage, renamePage } = useFormStore();
  const [editingPage, setEditingPage] = useState<number | null>(null);
  const [editValue, setEditValue] = useState("");
  const pages = schema?.pages ?? [];

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 border-b px-3 py-2 sm:px-4">
      {pages.map((page, index) => {
        const title = page.title || `Page ${index + 1}`;
        const saveTitle = () => {
          if (editValue.trim()) renamePage(index, editValue.trim());
          setEditingPage(null);
        };
        return (
          <div key={page.id} className="flex min-w-0 max-w-full items-center gap-1">
            {editingPage === index ? (
              <input aria-label="Page title" autoFocus value={editValue}
                onChange={(event) => setEditValue(event.target.value)} onBlur={saveTitle}
                onKeyDown={(event) => {
                  if (event.key === "Enter") saveTitle();
                  if (event.key === "Escape") setEditingPage(null);
                }}
                className="w-28 rounded border bg-background px-2 py-1 text-sm" />
            ) : (
              <button type="button" onClick={() => onSelect(index)} aria-pressed={pageIndex === index}
                className={`min-w-0 truncate rounded px-3 py-1.5 text-sm ${pageIndex === index ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
                {title}
              </button>
            )}
            {index === pageIndex && editingPage !== index && (
              <>
                <button type="button" aria-label={`Rename ${title}`} onClick={() => {
                  setEditValue(title);
                  setEditingPage(index);
                }}><Pencil className="h-3 w-3" /></button>
                {pages.length > 1 && (
                  <button type="button" aria-label={`Delete ${title}`} onClick={() => {
                    if (!window.confirm(`Delete ${title} and its fields?`)) return;
                    deletePage(index);
                    onSelect(Math.max(0, index - 1));
                  }}><Trash2 className="h-3 w-3" /></button>
                )}
              </>
            )}
          </div>
        );
      })}
      <button type="button" onClick={() => { addPage(); onSelect(pages.length); }}
        className="flex items-center gap-1 rounded px-3 py-1.5 text-sm hover:bg-muted">
        <Plus className="h-4 w-4" /> Add Page
      </button>
    </div>
  );
}
