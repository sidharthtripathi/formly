"use client";

import { useState, useCallback, useMemo } from "react";
import { FieldRenderer } from "@/components/builder/shared/FieldRenderer";
import { PageHeader } from "@/components/builder/shared/PageHeader";
import { ProgressBar } from "./ProgressBar";
import { Button } from "@/components/ui/button";
import type { FormSchema } from "@formly/shared/types/form-schema";
import { useSubmitResponse } from "@/hooks/useResponses";
import { getPageJump, isFieldVisible, isInputField, validateField } from "@/lib/forms/answers";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, Check } from "lucide-react";

interface PageRendererProps {
  schema: FormSchema;
  formId: string;
  preview?: boolean;
  otpVerificationToken?: string;
  selectedFieldId?: string | null;
  onFieldSelect?: (fieldId: string) => void;
}

export function PageRenderer({
  schema,
  formId,
  preview = false,
  otpVerificationToken,
  selectedFieldId,
  onFieldSelect,
}: PageRendererProps) {
  const [currentPage, setCurrentPage] = useState(0);
  const [previousPages, setPreviousPages] = useState<number[]>([]);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const submitResponse = useSubmitResponse();

  const pages = useMemo(() => schema.pages.length > 0 ? schema.pages : [{ id: "default", index: 0, title: "" }], [schema.pages]);
  const totalPages = pages.length;

  const currentPageFields = useMemo(
    () =>
      schema.fields
        .filter((f) => f.pageIndex === pages[currentPage]?.index && f.type !== "page_break" && f.type !== "hidden_field")
        .sort((a, b) => a.order - b.order),
    [schema.fields, pages, currentPage]
  );

  const visibleFields = currentPageFields.filter((field) => isFieldVisible(field, answers));

  const validatePage = () => {
    const nextErrors: Record<string, string> = {};
    for (const field of visibleFields.filter(isInputField)) {
      const error = validateField(field, answers, { allowBrowserFile: true });
      if (error) nextErrors[field.id] = error;
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleNext = () => {
    if (!validatePage()) return;
    const jumpTo = getPageJump(visibleFields, answers);
    const jumpIndex = jumpTo ? pages.findIndex((page) => page.id === jumpTo) : -1;
    setPreviousPages([...previousPages, currentPage]);
    setCurrentPage(jumpIndex > currentPage ? jumpIndex : currentPage + 1);
  };

  const handlePrev = () => {
    const previous = previousPages.at(-1);
    if (previous === undefined) return;
    setPreviousPages(previousPages.slice(0, -1));
    setCurrentPage(previous);
  };

  const handleSubmit = async () => {
    if (!validatePage()) return;

    setIsSubmitting(true);
    try {
      if (!preview) await submitResponse.mutateAsync({ formId, answers, otpVerificationToken });
      setIsComplete(true);
      const destination = schema.settings?.redirectUrl;
      if (!preview && destination && /^https?:\/\//i.test(destination)) window.location.assign(destination);
    } catch (error) {
      setErrors({ _submit: error instanceof Error ? error.message : "Failed to submit. Please try again." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFieldChange = useCallback((fieldId: string, value: unknown) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: value }));
    setErrors((prev) => {
      if (prev[fieldId]) {
        const next = { ...prev };
        delete next[fieldId];
        return next;
      }
      return prev;
    });
  }, []);

  if (isComplete) {
    return (
      <div className="text-center space-y-4 py-12">
        <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto">
          <Check className="w-8 h-8 text-primary" />
        </div>
        <h2 className="text-2xl font-bold">{schema.settings?.successMessage || "Thank you!"}</h2>
        {!preview && schema.settings?.redirectUrl && (
          <p className="text-muted-foreground">Redirecting...</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {totalPages > 1 && schema.settings?.showProgressBar !== false && (
        <ProgressBar current={currentPage + 1} total={totalPages} />
      )}

      <PageHeader page={pages[currentPage]} />
      <div className="space-y-6">
        {visibleFields.map((field) => {
          const rendered = (
            <FieldRenderer
              field={field}
              formId={formId}
              value={answers[field.id]}
              onChange={(val) => handleFieldChange(field.id, val)}
              error={errors[field.id]}
            />
          );
          if (!onFieldSelect) return <div key={field.id}>{rendered}</div>;
          const isSelected = field.id === selectedFieldId;
          return (
            <div
              key={field.id}
              data-preview-field
              className={cn(
                "rounded-lg transition-all cursor-pointer hover:bg-muted/50",
                isSelected && "ring-2 ring-primary ring-offset-2",
              )}
              onClick={(event) => {
                event.stopPropagation();
                onFieldSelect(field.id);
              }}
            >
              <div inert>{rendered}</div>
            </div>
          );
        })}
      </div>

      {errors._submit && (
        <p className="text-sm text-destructive">{errors._submit}</p>
      )}

      <div className="flex justify-between gap-4">
        <Button
          type="button"
          variant="outline"
          onClick={handlePrev}
          disabled={currentPage === 0 || isSubmitting}
        >
          <ChevronLeft className="w-4 h-4 mr-1" />
          Back
        </Button>

        {currentPage < totalPages - 1 ? (
          <Button
            type="button"
            onClick={handleNext}
          >
            Next
            <ChevronRight className="w-4 h-4 ml-1" />
          </Button>
        ) : (
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Submitting..." : "Submit"}
            {!isSubmitting && <Check className="w-4 h-4 ml-1" />}
          </Button>
        )}
      </div>
    </div>
  );
}
