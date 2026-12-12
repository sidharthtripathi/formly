"use client";

import { useContext, useId, useState, type ChangeEvent } from "react";
import { ImagePlus } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { FieldMedia } from "@formly/shared/types/form-schema";
import { FIELD_MEDIA_ACCEPT, PAGE_BANNER_ACCEPT, fieldMediaPath, getMediaExtension } from "@/lib/forms/field-media";
import { FieldMediaFormContext } from "../shared/QuestionMedia";

export function FieldMediaEditor({ onAdd, pageBanner = false }: { onAdd: (media: FieldMedia) => void; pageBanner?: boolean }) {
  const formId = useContext(FieldMediaFormContext);
  const inputId = useId();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function upload(file: File) {
    if (pageBanner && (!file.type.startsWith("image/") || !getMediaExtension(file.type))) {
      setError("Choose a supported image for the page banner.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(fieldMediaPath(formId), { method: "POST", body });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.data) throw new Error(result?.error || "Unable to upload the media.");
      onAdd(result.data);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to upload the media.");
    } finally {
      setUploading(false);
    }
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void upload(file);
  }

  return (
    <div className="space-y-2">
      {pageBanner ? (
        <label htmlFor={inputId}
          className="flex min-h-20 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground hover:bg-muted/50 focus-within:ring-2 focus-within:ring-ring/50">
          <ImagePlus aria-hidden className="size-4" />
          Banner image
          <input id={inputId} type="file" accept={PAGE_BANNER_ACCEPT} disabled={uploading} className="sr-only"
            onChange={chooseFile} />
        </label>
      ) : (
        <>
          <label htmlFor={inputId} className="text-sm font-medium">Question media</label>
          <p className="text-sm text-muted-foreground">Add an image, GIF, video, or audio above the answer.</p>
          <Input id={inputId} type="file" accept={FIELD_MEDIA_ACCEPT} disabled={uploading} onChange={chooseFile} />
        </>
      )}
      {uploading && <p role="status" className="text-sm text-muted-foreground">Uploading…</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
