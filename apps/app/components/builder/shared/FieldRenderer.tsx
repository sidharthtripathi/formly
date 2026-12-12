"use client";

import { Fragment, useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import type { FieldType, FormField, LocationAnswer } from "@formly/shared/types/form-schema";
import { getChoiceOptions, getMaxSelections } from "@formly/shared/utils";
import { Star, Heart, Check, X } from "lucide-react";
import { RankingInput } from "./RankingInput";
import { LocationInput } from "./LocationInput";
import { QuestionMedia } from "./QuestionMedia";
import { getFieldMediaItems } from "@/lib/forms/field-media";

export const FIELD_PLACEHOLDERS: Partial<Record<FieldType, string>> = {
  short_text: "Respondent’s answer",
  long_text: "Respondent’s answer",
  email: "name@example.com",
  phone: "Phone number",
  url: "https://",
  number: "Enter a number",
  password: "Enter a password",
  signature: "Type your signature",
  dropdown: "Select an option",
  multi_select_dropdown: "Select options",
};

export const QUESTION_TITLE_CLASS = "whitespace-pre-wrap text-lg font-semibold tracking-tight [overflow-wrap:anywhere]";
export const QUESTION_DESCRIPTION_CLASS = "whitespace-pre-wrap text-sm text-muted-foreground [overflow-wrap:anywhere]";
export const CHOICE_ROW_CLASS = "relative flex min-w-0 items-center gap-3 rounded-lg border p-3";
export const CHOICE_LABEL_CLASS = "min-w-0 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]";

interface FieldRendererProps {
  field: FormField;
  formId?: string;
  value?: unknown;
  onChange?: (value: unknown) => void;
  error?: string;
  disabled?: boolean;
  className?: string;
  titlePlaceholder?: string;
  descriptionPlaceholder?: string;
  readOnly?: boolean;
  onRemoveMedia?: (id: string) => void;
  authoring?: {
    label: ReactNode;
    helpText?: ReactNode;
    response?: ReactNode;
    matrixLabel?: (axis: "row" | "column", label: string, index: number) => ReactNode;
  };
}

export function FieldRenderer({
  field,
  formId,
  value,
  onChange,
  error,
  disabled,
  className,
  titlePlaceholder,
  descriptionPlaceholder,
  readOnly,
  onRemoveMedia,
  authoring,
}: FieldRendererProps) {
  const { type, label, helpText, required, validation } = field;
  const mediaItems = getFieldMediaItems(field.media);
  const inputId = useId();
  const displayedTitle = label.trim() ? label : titlePlaceholder;
  const titleIsPlaceholder = !label.trim() && !!titlePlaceholder;
  const options = getChoiceOptions(field) ?? field.options;
  const placeholder = field.placeholder || FIELD_PLACEHOLDERS[type];
  const description = field.showDescription === false ? undefined : helpText?.trim() ? helpText : descriptionPlaceholder;
  const maxSelections = getMaxSelections(field, options?.length ?? 0);
  const hasSelectionLimit = (type === "multiple_choice" || type === "multi_select_dropdown") &&
    maxSelections > 0 && maxSelections < (options?.length ?? 0);

  const baseProps = {
    disabled,
    "aria-label": label,
    placeholder,
    className: cn(
      "w-full",
      error && "border-destructive",
      className
    ),
  };

  const renderField = () => {
    switch (type) {
      case "short_text":
        return (
          <Input
            {...baseProps}
            value={value as string || ""}
            onChange={(e) => onChange?.(e.target.value)}
            maxLength={validation?.maxLength}
          />
        );

      case "long_text":
        return (
          <Textarea
            {...baseProps}
            value={value as string || ""}
            onChange={(e) => onChange?.(e.target.value)}
            rows={4}
            className={cn(baseProps.className, "min-h-[100px] resize-none")}
            maxLength={validation?.maxLength}
          />
        );

      case "email":
        return (
          <Input
            {...baseProps}
            type="email"
            value={value as string || ""}
            onChange={(e) => onChange?.(e.target.value)}
          />
        );

      case "phone":
        return (
          <Input
            {...baseProps}
            type="tel"
            value={value as string || ""}
            onChange={(e) => onChange?.(e.target.value)}
          />
        );

      case "url":
        return (
          <Input
            {...baseProps}
            type="url"
            value={value as string || ""}
            onChange={(e) => onChange?.(e.target.value)}
          />
        );

      case "number":
        return (
          <Input
            {...baseProps}
            type="number"
            value={value as number || ""}
            onChange={(e) => onChange?.(e.target.value === "" ? undefined : Number(e.target.value))}
            min={validation?.min}
            max={validation?.max}
            step={validation?.max ? 1 : undefined}
          />
        );

      case "password":
        return (
          <Input
            {...baseProps}
            type="password"
            value={value as string || ""}
            onChange={(e) => onChange?.(e.target.value)}
          />
        );

      case "single_choice":
        return (
          <div className="space-y-2">
            {options?.map((opt) => (
              <motion.label
                key={opt.id}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                className={cn(
                  CHOICE_ROW_CLASS, "cursor-pointer transition-colors",
                  value === opt.value && "border-primary bg-primary/5",
                  disabled && "opacity-50 cursor-not-allowed"
                )}
              >
                <input
                  type="radio"
                  name={inputId}
                  value={opt.value}
                  checked={value === opt.value}
                  onChange={() => onChange?.(opt.value)}
                  disabled={disabled}
                  className="size-4 shrink-0"
                />
                <span className={CHOICE_LABEL_CLASS}>{opt.label}</span>
              </motion.label>
            ))}
          </div>
        );

      case "multiple_choice":
        return (
          <div className="space-y-2">
            {options?.map((opt) => {
              const arr = (value as string[]) || [];
              return (
                <motion.label
                  key={opt.id}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  className={cn(
                    CHOICE_ROW_CLASS, "cursor-pointer transition-colors",
                    arr.includes(opt.value) && "border-primary bg-primary/5",
                    disabled && "opacity-50 cursor-not-allowed"
                  )}
                >
                  <input
                    type="checkbox"
                    value={opt.value}
                    checked={arr.includes(opt.value)}
                    onChange={(e) => {
                      const newArr = e.target.checked
                        ? [...arr, opt.value]
                        : arr.filter((v) => v !== opt.value);
                      onChange?.(newArr);
                    }}
                    disabled={disabled || (!arr.includes(opt.value) && arr.length >= maxSelections)}
                    className="size-4 shrink-0 rounded"
                  />
                  <span className={CHOICE_LABEL_CLASS}>{opt.label}</span>
                </motion.label>
              );
            })}
          </div>
        );

      case "dropdown":
        return (
          <select
            className={cn(
              "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm",
              baseProps.className
            )}
            value={value as string || ""}
            onChange={(e) => onChange?.(e.target.value)}
            disabled={disabled}
          >
            <option value="">{placeholder}</option>
            {options?.map((opt) => (
              <option key={opt.id} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        );

      case "multi_select_dropdown":
        const multiVal = (value as string[]) || [];
        return (
          <div className="space-y-1">
            <select
              className={cn(
                "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm",
                baseProps.className
              )}
              onChange={(e) => {
                if (e.target.value && !multiVal.includes(e.target.value) && multiVal.length < maxSelections) {
                  onChange?.([...multiVal, e.target.value]);
                }
                e.target.value = "";
              }}
              disabled={disabled || multiVal.length >= maxSelections}
            >
              <option value="">{placeholder}</option>
              {options?.filter((opt) => !multiVal.includes(opt.value)).map((opt) => (
                <option key={opt.id} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-1">
              {multiVal.map((v) => (
                <span
                  key={v}
                  className="inline-flex items-center gap-1 px-2 py-1 bg-secondary rounded text-xs"
                >
                  {options?.find((o) => o.value === v)?.label || v}
                  <button
                    type="button"
                    onClick={() => onChange?.(multiVal.filter((x) => x !== v))}
                    className="ml-1 hover:text-destructive"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        );

      case "yes_no":
        return (
          <div className="flex gap-4">
            {["Yes", "No"].map((opt) => (
              <label
                key={opt}
                className={cn(
                  "flex-1 flex items-center justify-center gap-2 p-3 rounded-lg border cursor-pointer transition-colors",
                  value === (opt === "Yes") && "border-primary bg-primary/5",
                  disabled && "opacity-50 cursor-not-allowed"
                )}
              >
                <input
                  type="radio"
                  name={inputId}
                  checked={value === (opt === "Yes")}
                  onChange={() => onChange?.(opt === "Yes")}
                  disabled={disabled}
                  className="sr-only"
                />
                <span className="text-sm font-medium">{opt}</span>
              </label>
            ))}
          </div>
        );

      case "rating":
        const max = field.ratingMax || 5;
        return (
          <div className="flex gap-1">
            {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
              <motion.button
                key={n}
                type="button"
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => onChange?.(n)}
                disabled={disabled}
                className={cn(
                  "p-1 transition-colors",
                  n <= (value as number || 0) && "text-primary",
                  n > (value as number || 0) && "text-muted-foreground"
                )}
              >
                <Star className="w-6 h-6 fill-current" />
              </motion.button>
            ))}
          </div>
        );

      case "nps":
        return (
          <div className="flex gap-1 flex-wrap">
            {Array.from({ length: 11 }, (_, i) => i).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => onChange?.(n)}
                disabled={disabled}
                className={cn(
                  "w-10 h-10 rounded border text-sm transition-colors",
                  n === (value as number) && "border-primary bg-primary text-primary-foreground",
                  n !== (value as number) && "hover:bg-accent"
                )}
              >
                {n}
              </button>
            ))}
          </div>
        );

      case "likert_scale":
        const points = validation?.max || 5;
        const labels = ["Strongly Disagree", "Disagree", "Neutral", "Agree", "Strongly Agree"].slice(0, points);
        return (
          <div className="flex gap-2 flex-wrap">
            {Array.from({ length: points }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => onChange?.(n)}
                disabled={disabled}
                className={cn(
                  "flex-1 min-w-[80px] p-3 rounded-lg border text-center text-sm transition-colors",
                  n === (value as number) && "border-primary bg-primary text-primary-foreground",
                  n !== (value as number) && "hover:bg-accent"
                )}
              >
                <div className="font-medium">{n}</div>
                <div className="text-xs text-muted-foreground mt-1">{labels[n - 1]?.split(" ")[0]}</div>
              </button>
            ))}
          </div>
        );

      case "ranking":
        return (
          <RankingInput
            label={label}
            options={options ?? []}
            value={Array.isArray(value) ? value : undefined}
            onChange={onChange}
            disabled={disabled}
          />
        );

      case "date":
      case "time":
      case "date_time":
      case "date_range": {
        const inputType = type === "date_time" ? "datetime-local" : type === "time" ? "time" : "date";
        const min = type === "date" && validation?.min ? new Date(validation.min).toISOString().split("T")[0] : undefined;
        const max = type === "date" && validation?.max ? new Date(validation.max).toISOString().split("T")[0] : undefined;
        if (type !== "date_range" && !field.includeEnd) {
          return (
            <Input {...baseProps} type={inputType} min={min} max={max} value={typeof value === "string" ? value : ""}
              onChange={(event) => onChange?.(event.target.value)} />
          );
        }
        const range = typeof value === "object" && value ? value as { start?: string; end?: string } : {};
        const partName = type === "time" ? "time" : type === "date_time" ? "date and time" : "date";
        return (
          <div className="grid gap-2 sm:grid-cols-2">
            {(["start", "end"] as const).map((part) => {
              const partLabel = `${part === "start" ? "Start" : "End"} ${partName}`;
              return (
                <label key={part} className="min-w-0 space-y-1 text-sm text-muted-foreground">
                  <span>{partLabel}</span>
                  <Input {...baseProps} aria-label={`${label} ${partLabel.toLowerCase()}`}
                    type={inputType} min={min} max={max} value={range[part] ?? ""}
                    onChange={(event) => {
                      const next = { start: range.start ?? "", end: range.end ?? "", [part]: event.target.value };
                      onChange?.(next.start || next.end ? next : undefined);
                    }} />
                </label>
              );
            })}
          </div>
        );
      }

      case "file_upload":
        return (
          <div className="border-2 border-dashed rounded-lg p-6 text-center">
            <input
              type="file"
              id={inputId}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onChange?.(file);
              }}
              disabled={disabled}
              accept={validation?.allowedFileTypes?.join(",")}
            />
            <label
              htmlFor={inputId}
              className={cn("cursor-pointer", disabled && "opacity-50 cursor-not-allowed")}
            >
              {value ? (
                <span className="text-sm">{(value as File).name}</span>
              ) : (
                <span className="text-sm text-muted-foreground">
                  Click to upload{validation?.allowedFileTypes ? ` (${validation.allowedFileTypes.join(", ")})` : ""}
                </span>
              )}
            </label>
          </div>
        );

      case "image_upload":
        return (
          <div className="border-2 border-dashed rounded-lg p-6 text-center">
            <input
              type="file"
              id={inputId}
              className="hidden"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onChange?.(file);
              }}
              disabled={disabled}
            />
            <label
              htmlFor={inputId}
              className={cn("cursor-pointer block", disabled && "opacity-50 cursor-not-allowed")}
            >
              {value ? (
                <span className="text-sm">{(value as File).name}</span>
              ) : (
                <span className="text-sm text-muted-foreground">Click to upload image</span>
              )}
            </label>
          </div>
        );

      case "signature":
        return (
          <div className="border rounded-lg p-4 bg-card">
            <textarea
              {...baseProps}
              value={value as string || ""}
              onChange={(e) => onChange?.(e.target.value)}
              className={cn(baseProps.className, "font-serif text-lg min-h-[100px]")}
            />
          </div>
        );

      case "section_header":
        return (
          <div className="space-y-1">
            {authoring?.label ?? <h3 className={cn("text-lg font-semibold", titleIsPlaceholder && "text-muted-foreground")}>{displayedTitle}</h3>}
            {authoring?.helpText ?? (description && <p className="text-sm text-muted-foreground">{description}</p>)}
          </div>
        );

      case "statement":
        return (
          authoring?.label ?? <p className="text-sm text-muted-foreground whitespace-pre-wrap">{helpText || label}</p>
        );

      case "page_break":
        return null;

      case "matrix":
        const rows = field.matrixRows || [];
        const cols = field.matrixColumns || [];
        const matrixVal = (value as Record<string, string>) || {};
        return (
          <div className="overflow-x-auto">
            <div className="grid items-center gap-2" style={{ gridTemplateColumns: `minmax(5rem, auto) repeat(${cols.length}, minmax(4.5rem, 1fr))` }}>
              <div />
              {cols.map((col, index) => (
                <div key={index} className="text-center text-xs font-medium">{authoring?.matrixLabel?.("column", col, index) ?? col}</div>
              ))}
              {rows.map((row, index) => (
                <Fragment key={index}>
                  <div className="pr-2 text-sm">{authoring?.matrixLabel?.("row", row, index) ?? row}</div>
                  {cols.map((col, colIndex) => (
                    <div key={colIndex} className="flex justify-center">
                      <input
                        type="radio"
                        name={`${inputId}-${row}`}
                        checked={matrixVal[row] === col}
                        onChange={() => onChange?.({ ...matrixVal, [row]: col })}
                        disabled={disabled}
                        className="w-4 h-4"
                      />
                    </div>
                  ))}
                </Fragment>
              ))}
            </div>
          </div>
        );

      case "slider": {
        const sliderMin = field.sliderMin ?? 0;
        const sliderMax = field.sliderMax ?? 100;
        const sliderStep = field.sliderStep ?? 1;
        return (
          <div className="space-y-2">
            <input
              type="range"
              min={sliderMin}
              max={sliderMax}
              step={sliderStep}
              value={value as number ?? sliderMin}
              onChange={(e) => onChange?.(Number(e.target.value))}
              disabled={disabled}
              className="w-full"
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{sliderMin}</span>
              <span className="font-medium">{(value as number) ?? sliderMin}</span>
              <span>{sliderMax}</span>
            </div>
          </div>
        );
      }

      case "address":
        const addrVal = (value as Record<string, string>) || {};
        const addrFields = ["street", "city", "state", "country", "zip"] as const;
        return (
          <div className="space-y-2">
            {addrFields.map((f) => (
              <Input
                key={f}
                {...baseProps}
                placeholder={f.charAt(0).toUpperCase() + f.slice(1)}
                value={addrVal[f] || ""}
                onChange={(e) => onChange?.({ ...addrVal, [f]: e.target.value })}
              />
            ))}
          </div>
        );

      case "location":
        return (
          <LocationInput
            label={label}
            value={value as LocationAnswer | undefined}
            onChange={onChange}
            disabled={disabled || Boolean(authoring)}
          />
        );

      case "hidden_field":
        return <input type="hidden" value={field.hiddenDefaultValue || ""} />;

      case "calculated_field":
        return (
          <div className="p-3 bg-muted rounded-md text-sm">
            {helpText || "Calculated field"}
          </div>
        );

      default:
        return <Input {...baseProps} />;
    }
  };

  if (type === "section_header" || type === "statement" || type === "page_break" || type === "hidden_field") {
    return <>{renderField()}</>;
  }

  return (
    <div className="space-y-2">
      {authoring?.label ?? (
        <div className="flex items-start gap-1">
          <p className={cn(QUESTION_TITLE_CLASS, titleIsPlaceholder && "text-muted-foreground")}>
            {displayedTitle}
          </p>
          {required && <span className="text-destructive text-lg">*</span>}
        </div>
      )}
      {authoring?.helpText ?? (description && <p className={QUESTION_DESCRIPTION_CLASS}>{description}</p>)}
      {hasSelectionLimit && <p className="text-sm text-muted-foreground">Select up to {maxSelections}.</p>}
      {mediaItems.length > 0 && (
        <div className="space-y-3">
          {mediaItems.map((media) => (
            <QuestionMedia key={media.id} media={media} formId={formId} readOnly={readOnly}
              onRemove={onRemoveMedia && (() => onRemoveMedia(media.id))} />
          ))}
        </div>
      )}
      {authoring ? authoring.response ?? (
        authoring.matrixLabel ? renderField() : <div inert>{renderField()}</div>
      ) : readOnly ? <div inert>{renderField()}</div> : renderField()}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
