"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type InlineTextProps = Omit<ComponentProps<"textarea">, "value"> & { value: string };

export function InlineText({ value, placeholder, className, ...props }: InlineTextProps) {
  const textStyle = cn("whitespace-pre-wrap [overflow-wrap:anywhere]", className);

  return (
    <div className="relative min-w-0">
      <span aria-hidden className={cn("invisible block", textStyle)}>
        {value || placeholder}{"\u200b"}
      </span>
      <textarea
        {...props}
        rows={1}
        value={value}
        placeholder={placeholder}
        className={cn(
          "absolute inset-0 block size-full resize-none overflow-hidden border-0 bg-transparent p-0 [outline-style:none] focus:[outline-style:none]",
          textStyle,
        )}
      />
    </div>
  );
}
