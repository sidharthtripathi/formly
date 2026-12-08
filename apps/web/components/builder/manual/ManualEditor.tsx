"use client";

import { useState } from "react";
import { useFormStore } from "@/stores/formStore";
import { FieldList } from "./FieldList";
import { PropertyPanel } from "./PropertyPanel";
import { PageTabs } from "./PageTabs";

export function ManualEditor() {
  const { schema, selectedFieldId, selectField } = useFormStore();
  const [activePage, setActivePage] = useState(0);

  if (!schema) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center text-muted-foreground">
          <p>No form loaded</p>
        </div>
      </div>
    );
  }

  const pageIndex = Math.min(activePage, schema.pages.length - 1);

  return (
    <div className="flex h-[calc(100vh-57px)]">
      {/* Field List - Left */}
      <div className="w-1/2 border-r flex flex-col bg-background">
        <PageTabs pageIndex={pageIndex} onSelect={(index) => { setActivePage(index); selectField(null); }} />
        <FieldList pageIndex={pageIndex} />
      </div>

      {/* Property Panel - Right */}
      <div className="w-1/2 overflow-auto bg-muted/20">
        {selectedFieldId ? (
          <PropertyPanel fieldId={selectedFieldId} />
        ) : (
          <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
            Select a field to edit its properties
          </div>
        )}
      </div>
    </div>
  );
}
