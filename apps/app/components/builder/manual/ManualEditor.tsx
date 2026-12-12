"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useFormStore } from "@/stores/formStore";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { FieldType } from "@formly/shared/types/form-schema";
import { Plus, X } from "lucide-react";
import { AddFieldMenu } from "./AddFieldMenu";
import { FieldList } from "./FieldList";
import { PropertyPanel } from "./PropertyPanel";
import { PageTabs } from "./PageTabs";
import { PageHeader } from "../shared/PageHeader";

const desktopQuery = "(min-width: 1024px)";

function subscribeToDesktopWidth(notify: () => void) {
  const query = window.matchMedia(desktopQuery);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

export function ManualEditor({ locked = false, focusFieldId }: { locked?: boolean; focusFieldId?: string }) {
  const { schema, setSchema, selectedFieldId, selectField, addField, addPage, updatePageHeading } = useFormStore();
  const [activePage, setActivePage] = useState(() => {
    const target = schema?.fields.find((field) => field.id === focusFieldId);
    return Math.max(0, schema?.pages.findIndex((page) => page.index === target?.pageIndex) ?? 0);
  });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const settingsTrigger = useRef<HTMLElement | null>(null);
  const pendingFocus = useRef<string | undefined>(undefined);
  const isDesktop = useSyncExternalStore(
    subscribeToDesktopWidth,
    () => window.matchMedia(desktopQuery).matches,
    () => false,
  );

  useEffect(() => {
    if (!focusFieldId) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(`field-card-${focusFieldId}`)?.scrollIntoView({ block: "nearest" });
      document.getElementById(`field-content-${focusFieldId}`)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusFieldId]);

  if (!schema) return null;

  const pagePosition = Math.max(0, Math.min(activePage, schema.pages.length - 1));
  const page = schema.pages[pagePosition];
  const pageIndex = page?.index ?? 0;
  const selectedField = schema.fields.find((field) => field.id === selectedFieldId && field.pageIndex === pageIndex);
  const editing = !locked && !!selectedField && (isDesktop || mobileSettingsOpen);
  const panelTitle = pickerOpen ? "Choose a field" : "Field settings";

  function restoreCanvasFocus() {
    const fieldId = pendingFocus.current;
    pendingFocus.current = undefined;
    const input = fieldId ? document.getElementById(`field-content-${fieldId}`) : null;
    if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) {
      input.focus();
      input.select();
    } else {
      const returnTarget = settingsTrigger.current?.isConnected ? settingsTrigger.current : addButton.current;
      returnTarget?.focus({ preventScroll: true });
    }
    settingsTrigger.current = null;
  }

  function closePanel() {
    if (pickerOpen) setPickerOpen(false);
    else {
      selectField(null);
      setMobileSettingsOpen(false);
    }
    if (isDesktop) requestAnimationFrame(restoreCanvasFocus);
  }

  function insertField(type: FieldType, label: string) {
    if (type === "page_break") {
      addPage();
      setActivePage(Math.max(0, (useFormStore.getState().schema?.pages.length ?? 1) - 1));
    } else {
      pendingFocus.current = addField(type, pageIndex, label);
    }
    setPickerOpen(false);
    if (isDesktop) requestAnimationFrame(restoreCanvasFocus);
  }

  const panelBody = pickerOpen
    ? <AddFieldMenu onSelect={insertField} />
    : selectedField && <PropertyPanel key={selectedField.id} fieldId={selectedField.id} />;

  return (
    <div className="mx-auto grid w-full max-w-screen-2xl min-w-0 flex-1 items-start lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-label="Form canvas" className="min-w-0 px-4 py-6 sm:px-8 sm:py-10"
        onClick={(event) => {
          if (event.target instanceof Element && !event.target.closest("article, button, input, textarea, select")) selectField(null);
        }}>
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="rounded-2xl border border-border/70 bg-card px-4 py-6 sm:px-7 sm:py-8">
            <input
              aria-label="Form title"
              maxLength={200}
              disabled={locked}
              value={schema.title}
              onChange={(event) => setSchema({ ...schema, title: event.target.value })}
              placeholder="Untitled Form"
              className="w-full border-0 bg-transparent px-2 py-1 text-3xl font-semibold tracking-tight [outline-style:none] focus:[outline-style:none] sm:text-4xl"
            />
            <textarea
              aria-label="Form description"
              maxLength={4000}
              rows={1}
              disabled={locked}
              value={schema.description ?? ""}
              onChange={(event) => setSchema({ ...schema, description: event.target.value })}
              placeholder="Form description (optional)"
              className="mt-2 block w-full resize-none border-0 bg-transparent px-2 py-1 text-sm text-muted-foreground [field-sizing:content] [outline-style:none] focus:[outline-style:none] sm:text-base"
            />
          </div>
          <PageTabs pageIndex={pagePosition} locked={locked} onSelect={(index) => {
            setActivePage(index);
            selectField(null);
            setPickerOpen(false);
            setMobileSettingsOpen(false);
          }} />
          <PageHeader key={page?.id} page={page} onChange={!locked && page ? (patch) => updatePageHeading(page.id, patch) : undefined} />
          <FieldList pageIndex={pageIndex} locked={locked} onOpenSettings={(id) => {
            settingsTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            selectField(id);
            setPickerOpen(false);
            if (!isDesktop) setMobileSettingsOpen(true);
          }} />
          <div className="flex justify-center border-t border-dashed pb-6 pt-4">
            <Button ref={addButton} type="button" variant="outline" size="lg"
              disabled={locked} aria-expanded={pickerOpen}
              className="rounded-full border-indigo-500/30 text-indigo-700 dark:text-indigo-300"
              onClick={() => {
                settingsTrigger.current = null;
                selectField(null);
                setMobileSettingsOpen(false);
                setPickerOpen(true);
              }}>
              <Plus aria-hidden /> Add Field
            </Button>
          </div>
        </div>
      </section>

      {isDesktop && (pickerOpen || editing) && (
        <aside aria-label={panelTitle} className="sticky top-16 flex max-h-[calc(100dvh-4rem)] flex-col border-l border-b bg-popover"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              closePanel();
            }
          }}>
          <div className="flex shrink-0 items-center justify-between border-b px-4 py-3">
            <h2 className="text-sm font-semibold">{panelTitle}</h2>
            <Button type="button" size="icon-sm" variant="ghost" aria-label={pickerOpen ? "Close field picker" : "Close field settings"}
              onClick={closePanel}><X /></Button>
          </div>
          <div data-field-picker={pickerOpen || undefined} className="min-h-0 overflow-y-auto overscroll-contain">{panelBody}</div>
        </aside>
      )}

      {!isDesktop && (
        <Dialog open={pickerOpen || editing} onOpenChange={(open) => { if (!open) closePanel(); }}>
          <DialogContent aria-describedby={undefined} showCloseButton={false}
            className="inset-y-0 left-auto right-0 flex h-dvh max-h-dvh w-full max-w-sm translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0"
            onOpenAutoFocus={(event) => {
              const search = event.currentTarget instanceof HTMLElement
                ? event.currentTarget.querySelector<HTMLInputElement>('input[type="search"]')
                : null;
              if (search) {
                event.preventDefault();
                search.focus();
              }
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              requestAnimationFrame(restoreCanvasFocus);
            }}>
            <div className="flex shrink-0 items-center justify-between border-b px-4 py-3">
              <DialogTitle>{panelTitle}</DialogTitle>
              <Button type="button" size="icon-sm" variant="ghost" aria-label={pickerOpen ? "Close field picker" : "Close field settings"}
                onClick={closePanel}><X /></Button>
            </div>
            <div data-field-picker={pickerOpen || undefined} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{panelBody}</div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
