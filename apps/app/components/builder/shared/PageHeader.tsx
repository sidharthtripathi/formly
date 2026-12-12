"use client";

import type { FormPage, PageHeading } from "@formly/shared/types/form-schema";
import { getPageHeading } from "@/lib/forms/page-header";
import { QuestionMedia } from "./QuestionMedia";
import { InlineText } from "../manual/InlineText";
import { FieldMediaEditor } from "../manual/FieldMediaEditor";

const titleClass = "whitespace-pre-wrap break-words text-2xl font-semibold tracking-tight";
const descriptionClass = "whitespace-pre-wrap break-words text-sm text-muted-foreground";

export function PageHeader({ page, formId, onChange }: {
  page?: FormPage;
  formId?: string;
  onChange?: (patch: Partial<PageHeading>) => void;
}) {
  if (!page) return null;
  const { title, description, showDescription, banner } = getPageHeading(page);
  if (!onChange && !title?.trim() && !(showDescription && description?.trim()) && !banner) return null;

  return (
    <header className="space-y-2">
      {banner ? (
        <QuestionMedia media={banner} formId={formId} banner onRemove={onChange && (() => onChange({ banner: undefined }))} />
      ) : onChange && <FieldMediaEditor pageBanner onAdd={(image) => onChange({ banner: image })} />}
      {onChange ? (
        <InlineText aria-label="Page title" placeholder="Page title" className={titleClass} maxLength={200}
          value={title ?? ""} onChange={(event) => onChange({ title: event.target.value })} />
      ) : title?.trim() && <h2 className={titleClass}>{title}</h2>}
      {showDescription && (onChange ? (
        <InlineText aria-label="Page description" placeholder="Page description" className={descriptionClass} maxLength={4000}
          value={description ?? ""} onChange={(event) => onChange({ description: event.target.value })} />
      ) : description?.trim() && <p className={descriptionClass}>{description}</p>)}
      {onChange && (
        <label className="flex w-fit items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={Boolean(showDescription)}
            onChange={(event) => onChange({ showDescription: event.target.checked })} />
          Show page description
        </label>
      )}
    </header>
  );
}
