"use client";

import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { FieldType } from "@formly/shared/types/form-schema";
import {
  Type,
  Mail,
  Phone,
  Link,
  Hash,
  Circle,
  CheckSquare,
  Check,
  Star,
  Calendar,
  Clock,
  Upload,
  Image,
  MapPin,
  LocateFixed,
  Search,
} from "lucide-react";

export const FIELD_GROUPS = [
  {
    label: "Text Inputs",
    fields: [
      { type: "short_text" as FieldType, label: "Text", icon: Type, keywords: "short text long text" },
      { type: "email" as FieldType, label: "Email", icon: Mail },
      { type: "phone" as FieldType, label: "Phone", icon: Phone },
      { type: "url" as FieldType, label: "URL", icon: Link },
      { type: "number" as FieldType, label: "Number", icon: Hash },
    ],
  },
  {
    label: "Selection",
    fields: [
      { type: "single_choice" as FieldType, label: "Single Choice", icon: Circle },
      { type: "multiple_choice" as FieldType, label: "Multiple Choice", icon: CheckSquare },
      { type: "yes_no" as FieldType, label: "Yes/No", icon: Check },
      { type: "rating" as FieldType, label: "Rating", icon: Star },
    ],
  },
  {
    label: "Date & Time",
    fields: [
      { type: "date" as FieldType, label: "Date", icon: Calendar },
      { type: "time" as FieldType, label: "Time", icon: Clock },
      { type: "date_time" as FieldType, label: "Date & Time", icon: Calendar },
    ],
  },
  {
    label: "Media & File",
    fields: [
      { type: "file_upload" as FieldType, label: "File Upload", icon: Upload },
      { type: "image_upload" as FieldType, label: "Image Upload", icon: Image },
    ],
  },
  {
    label: "Address & Location",
    searchLabel: "Places",
    fields: [
      { type: "address" as FieldType, label: "Address", icon: MapPin },
      { type: "location" as FieldType, label: "Location", icon: LocateFixed },
    ],
  },
];

interface AddFieldMenuProps {
  onSelect: (type: FieldType, label: string) => void;
}

export function AddFieldMenu({ onSelect }: AddFieldMenuProps) {
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const terms = query.trim().toLowerCase().split(/\s+/);
  const groups = FIELD_GROUPS.map((group) => ({
    ...group,
    fields: group.fields.filter((field) => {
      const { label, type } = field;
      const aliases = "keywords" in field ? field.keywords : "";
      const keywords = `${label} ${type.replaceAll("_", " ")} ${group.searchLabel ?? group.label} ${aliases}`.toLowerCase();
      return terms.every((term) => keywords.includes(term));
    }),
  })).filter((group) => group.fields.length > 0);
  const matches = groups.flatMap((group) => group.fields);

  return (
    <>
      <div className="sticky top-0 z-10 border-b bg-popover px-4 py-3">
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            autoFocus
            type="search"
            aria-label="Search field types"
            placeholder="Search field types"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && matches[0]) {
                event.preventDefault();
                onSelect(matches[0].type, matches[0].label);
              }
              if (event.key === "ArrowDown") {
                const first = searchRef.current?.closest("[data-field-picker]")?.querySelector<HTMLButtonElement>("[data-field-choice]");
                if (first) {
                  event.preventDefault();
                  first.focus();
                }
              }
            }}
            className="h-9 pl-9"
          />
        </div>
      </div>
      <div className="space-y-4 px-3 py-4">
        {!matches.length && <p role="status" className="px-2 text-sm text-muted-foreground">No matching field types.</p>}
        {groups.map((group) => (
          <section key={group.label} className="space-y-1">
            <h3 className="px-2 pb-1 text-xs font-medium text-muted-foreground">{group.label}</h3>
            {group.fields.map(({ type, label, icon: Icon }) => (
              <Button key={type} data-field-choice type="button" variant="ghost"
                className="h-10 w-full justify-start gap-3 px-2 font-normal"
                onClick={() => onSelect(type, label)}>
                <span className="grid size-7 shrink-0 place-items-center rounded-md bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">
                  <Icon aria-hidden />
                </span>
                {label}
              </Button>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
