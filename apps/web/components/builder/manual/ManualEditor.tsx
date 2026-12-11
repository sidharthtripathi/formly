"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { useFormStore } from "@/stores/formStore";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { X } from "lucide-react";
import { FieldList } from "./FieldList";
import { PropertyPanel } from "./PropertyPanel";
import { PageTabs } from "./PageTabs";

const desktopQuery = "(min-width: 1024px)";

function subscribeToDesktopWidth(notify: () => void) {
  const query = window.matchMedia(desktopQuery);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

export function ManualEditor() {
  const { schema, selectedFieldId, selectField } = useFormStore();
  const [activePage, setActivePage] = useState(0);
  const canvasRef = useRef<HTMLElement>(null);
  const isDesktop = useSyncExternalStore(
    subscribeToDesktopWidth,
    () => window.matchMedia(desktopQuery).matches,
    () => false,
  );

  if (!schema) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center text-muted-foreground">
          <p>No form loaded</p>
        </div>
      </div>
    );
  }

  const pageIndex = Math.max(0, Math.min(activePage, schema.pages.length - 1));
  const selectedField = schema.fields.find((field) => field.id === selectedFieldId);

  return (
    <div className="flex min-w-0 flex-1 items-start bg-muted/30">
      <section aria-label="Form canvas" tabIndex={-1} ref={canvasRef} className="min-w-0 flex-1 px-3 py-5 sm:px-8 sm:py-8">
        <div className="mx-auto w-full max-w-3xl rounded-xl border bg-card shadow-sm">
          <PageTabs pageIndex={pageIndex} onSelect={(index) => { setActivePage(index); selectField(null); }} />
          <FieldList pageIndex={pageIndex} />
        </div>
      </section>

      {isDesktop && selectedField && (
        <aside aria-label="Field settings" className="sticky top-16 max-h-[calc(100dvh-4rem)] w-80 shrink-0 self-start overflow-y-auto border-l bg-background xl:w-96">
          <div className="flex items-center justify-between border-b px-5 py-3">
            <h2 className="text-sm font-semibold">Field settings</h2>
            <Button size="icon-sm" variant="ghost" aria-label="Close field settings"
              onClick={() => { selectField(null); canvasRef.current?.focus(); }}><X /></Button>
          </div>
          <PropertyPanel key={selectedField.id} fieldId={selectedField.id} />
        </aside>
      )}

      {!isDesktop && (
        <Dialog open={!!selectedField} onOpenChange={(open) => { if (!open) selectField(null); }}>
          <DialogContent aria-describedby={undefined} showCloseButton={false} className="bottom-0 left-0 top-auto block max-h-[85dvh] max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-b-none rounded-t-2xl p-0 sm:max-w-none"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              canvasRef.current?.focus({ preventScroll: true });
            }}>
            <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-popover px-5 py-3">
              <DialogTitle>Field settings</DialogTitle>
              <DialogClose asChild>
                <Button size="icon-sm" variant="ghost" aria-label="Close field settings"><X /></Button>
              </DialogClose>
            </div>
            {selectedField && <PropertyPanel key={selectedField.id} fieldId={selectedField.id} />}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
