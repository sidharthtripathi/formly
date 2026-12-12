"use client";

import { useContext, useId, useState, type ChangeEvent } from "react";
import { Input } from "@/components/ui/input";
import type { FieldMedia } from "@formly/shared/types/form-schema";
import { FIELD_MEDIA_ACCEPT, fieldMediaPath } from "@/lib/forms/field-media";
import { FieldMediaFormContext } from "../shared/QuestionMedia";

export function FieldMediaEditor({ onAdd }: { onAdd: (media: FieldMedia) => void }) {
  const formId = useContext(FieldMediaFormContext);
  const inputId = useId();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function upload(file: File) {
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
      <label htmlFor={inputId} className="text-sm font-medium">Question media</label>
      <p className="text-sm text-muted-foreground">Add an image, GIF, video, or audio above the answer.</p>
      <Input id={inputId} type="file" accept={FIELD_MEDIA_ACCEPT} disabled={uploading} onChange={chooseFile} />
      {uploading && <p role="status" className="text-sm text-muted-foreground">Uploading…</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
