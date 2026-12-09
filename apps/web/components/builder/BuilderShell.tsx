"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStore } from "@/stores/formStore";
import { SplitEditor } from "./ai-assist/SplitEditor";
import { ManualEditor } from "./manual/ManualEditor";
import { ModeToggle } from "./ModeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CollaboratorsEditor } from "./shared/CollaboratorsEditor";
import { PublishModal } from "./shared/PublishModal";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Loader2, Sparkles, Columns2, Rows2 } from "lucide-react";
import { authedFetch } from "@/lib/api-helpers";
import type { Form } from "@formly/shared/types/api";
import type { FormSchema } from "@formly/shared/types/form-schema";

interface BuilderShellProps {
  form: Form;
  initialSchema: FormSchema;
  initialMessage?: string | null;
  isLocked?: boolean;
  generationError?: string | null;
}

export function BuilderShell({ form, initialSchema, initialMessage, isLocked = false, generationError }: BuilderShellProps) {
  const { schema, builderMode, splitLayout, setSplitLayout, setSchema } = useFormStore();
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [published, setPublished] = useState(form.status === "published");
  const currentSchema = schema ?? initialSchema;
  const saved = useRef(currentSchema);
  const inFlight = useRef<Promise<void> | null>(null);

  useEffect(() => {
    if (isLocked || showPublishModal || saved.current === currentSchema || !currentSchema.title.trim()) return;
    let disposed = false;
    const timer = setTimeout(() => {
      const save = async () => {
        await inFlight.current;
        if (disposed || saved.current === currentSchema) return;
        setSaveStatus("saving");
        setError("");
        const request = authedFetch(`/api/forms/${form.id}`, {
          method: "PATCH", body: JSON.stringify({ schema: currentSchema }),
        }).then(() => {
          saved.current = currentSchema;
          setSaveStatus("saved");
        }).catch((error: unknown) => {
          setSaveStatus("idle");
          setError(error instanceof Error ? error.message : "Could not save your changes.");
        });
        inFlight.current = request;
        await request;
        if (inFlight.current === request) inFlight.current = null;
      };
      void save();
    }, 400);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [currentSchema, form.id, isLocked, showPublishModal]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Header */}
      <motion.header
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50"
      >
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4 pl-10">
            <span className="font-bold text-xl flex items-center gap-1">
              <Sparkles className="w-4 h-4 text-primary" />
              formly
            </span>
            <Input
              type="text"
              aria-label="Form title"
              value={currentSchema.title}
              disabled={isLocked}
              onChange={(event) => setSchema({ ...currentSchema, title: event.target.value })}
              placeholder="Untitled Form"
              className="bg-transparent border-0 text-lg font-medium focus:outline-none focus:ring-0 w-auto min-w-[200px] h-8"
            />
            <AnimatePresence mode="wait">
              {saveStatus === "saving" && (
                <motion.span
                  key="saving"
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="text-xs text-muted-foreground flex items-center gap-1"
                >
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Saving...
                </motion.span>
              )}
              {saveStatus === "saved" && (
                <motion.span
                  key="saved"
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="text-xs text-primary flex items-center gap-1"
                >
                  <Check className="w-3 h-3" />
                  Saved
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          <div className="flex items-center gap-3">
            {builderMode === "ai" && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSplitLayout(splitLayout === "side-by-side" ? "stacked" : "side-by-side")}
                title={splitLayout === "side-by-side" ? "Switch to Stacked layout" : "Switch to Side-by-Side layout"}
                className="gap-1.5"
              >
                {splitLayout === "side-by-side" ? <Rows2 className="w-3.5 h-3.5" /> : <Columns2 className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{splitLayout === "side-by-side" ? "Stacked" : "Side-by-Side"}</span>
              </Button>
            )}
            <ModeToggle />
            {form.role === "owner" && <CollaboratorsEditor formId={form.id} />}
            {published && <span className="text-sm text-primary">Published</span>}
            {(form.role === "owner" || form.role === "admin") && (
              <Button onClick={() => setShowPublishModal(true)} disabled={isLocked || saveStatus === "saving" || !currentSchema.title.trim()} size="sm">
                {published ? "Share" : "Publish"}
              </Button>
            )}
          </div>
        </div>
      </motion.header>

      {error && <p role="alert" className="px-4 py-2 text-sm text-destructive">{error}</p>}

      {/* Main Content */}
      <motion.div
        key={builderMode}
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="flex-1"
      >
        {builderMode === "ai" ? (
          <SplitEditor initialMessage={initialMessage} isLocked={isLocked} generationError={generationError} />
        ) : (
          <ManualEditor />
        )}
      </motion.div>

      {/* Publish Modal */}
      <AnimatePresence>
        {showPublishModal && (
          <PublishModal
            form={form}
            schema={currentSchema}
            onPublished={(updated) => {
              saved.current = updated.schema;
              setSchema(updated.schema);
              setPublished(updated.status === "published");
            }}
            open={showPublishModal}
            onClose={() => setShowPublishModal(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
