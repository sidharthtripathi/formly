"use client";

import type { FormField } from "@formly/shared/types/form-schema";

import { isFieldVisible } from "@/lib/forms/answers";

interface ConditionalWrapperProps {
  field: FormField;
  answers: Record<string, unknown>;
  children: React.ReactNode;
}

export function ConditionalWrapper({ field, answers, children }: ConditionalWrapperProps) {
  return isFieldVisible(field, answers) ? <>{children}</> : null;
}
