"use client";

import { createContext, useContext } from "react";
import { X } from "lucide-react";
import type { FieldMedia } from "@formly/shared/types/form-schema";
import { fieldMediaPath, getFieldMediaMime } from "@/lib/forms/field-media";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const FieldMediaFormContext = createContext("");

export function QuestionMedia({ media, formId, readOnly, onRemove, banner = false }: {
  media: FieldMedia;
  formId?: string;
  readOnly?: boolean;
  onRemove?: () => void;
  banner?: boolean;
}) {
  const builderFormId = useContext(FieldMediaFormContext);
  const id = builderFormId || formId;
  const mimeType = getFieldMediaMime(media.id);
  if (!id || !mimeType) return null;

  const src = `${fieldMediaPath(id)}/${media.id}`;
  const isImage = mimeType.startsWith("image/");
  const isVideo = mimeType.startsWith("video/");
  let content;
  if (isImage) {
    // Uploaded media is private and its dimensions are available after the browser loads it.
    // eslint-disable-next-line @next/next/no-img-element
    content = <img src={src} alt={media.alt ?? media.fileName} className={cn("block rounded-lg",
      banner ? "aspect-[3/1] w-full object-cover" : "h-auto max-h-[32rem] max-w-full object-contain")} />;
  } else if (isVideo) {
    content = <video src={src} aria-label={media.fileName} className="block max-h-[32rem] w-full rounded-lg bg-black" controls playsInline preload="metadata" />;
  } else {
    content = <audio src={src} aria-label={media.fileName} className="block w-full" controls preload="metadata" />;
  }
  return (
    <div className={cn("relative max-w-full", isImage && !banner && "w-fit", onRemove && "min-h-7 min-w-7")}>
      <div inert={readOnly && !isImage}>{content}</div>
      {onRemove && (
        <Button type="button" variant="outline" size="icon-sm" aria-label={`Remove ${media.fileName}`}
          className={cn("absolute z-20 size-7 rounded-full bg-background shadow-sm",
            isImage || isVideo ? "right-0 top-0" : "-right-2 -top-2")}
          onClick={onRemove}>
          <X aria-hidden />
        </Button>
      )}
    </div>
  );
}
