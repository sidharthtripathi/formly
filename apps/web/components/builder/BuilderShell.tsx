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
import { Check, Loader2, Eye, Columns2, Rows2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { PageRenderer } from "@/components/filler/PageRenderer";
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
    <div className="flex min-h-screen min-w-0 flex-col bg-background">
      <header className="sticky top-0 z-30 border-b bg-background">
        <div className="mx-auto grid min-w-0 max-w-screen-2xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 py-2 pl-14 pr-3 sm:gap-x-4 sm:pr-5 lg:flex lg:min-h-16">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Input
              type="text"
              aria-label="Form title"
              value={currentSchema.title}
              disabled={isLocked}
              onChange={(event) => setSchema({ ...currentSchema, title: event.target.value })}
              placeholder="Untitled Form"
              className="h-9 min-w-0 border-transparent bg-transparent pl-1 text-base font-semibold shadow-none hover:border-input sm:max-w-96"
            />
            <span role="status" className="shrink-0 text-muted-foreground">
              {saveStatus === "saving" && <><Loader2 aria-hidden className="size-4 animate-spin" /><span className="sr-only">Saving</span></>}
              {saveStatus === "saved" && <><Check aria-hidden className="size-4 text-emerald-700 dark:text-emerald-400" /><span className="sr-only">Saved</span></>}
            </span>
          </div>

          <div className="col-span-2 row-start-2 -ml-11 flex min-w-0 flex-wrap items-center gap-2 lg:ml-0">
            {builderMode === "ai" && (
              <Button variant="outline" size="icon-sm" className="hidden lg:inline-flex"
                onClick={() => setSplitLayout(splitLayout === "side-by-side" ? "stacked" : "side-by-side")}
                aria-label={splitLayout === "side-by-side" ? "Stack editor panels" : "Place editor panels side by side"}
                title={splitLayout === "side-by-side" ? "Stack editor panels" : "Place editor panels side by side"}>
                {splitLayout === "side-by-side" ? <Rows2 /> : <Columns2 />}
              </Button>
            )}
            <ModeToggle />
            {form.role === "owner" && <CollaboratorsEditor formId={form.id} />}
          </div>

          <div className="col-start-2 row-start-1 flex items-center gap-1.5 sm:gap-2">
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline" className="h-9" disabled={isLocked}>
                  <Eye className="hidden sm:block" /> Preview
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:max-w-2xl sm:p-8">
                <DialogHeader className="pr-8">
                  <DialogTitle className="text-xl">{currentSchema.title || "Untitled form"}</DialogTitle>
                  <DialogDescription>Preview the form as a respondent. Answers entered here are discarded.</DialogDescription>
                </DialogHeader>
                <PageRenderer schema={currentSchema} formId={form.id} preview />
              </DialogContent>
            </Dialog>
            {(form.role === "owner" || form.role === "admin") && (
              <Button onClick={() => setShowPublishModal(true)}
                disabled={isLocked || saveStatus === "saving" || !currentSchema.title.trim()}
                className="h-9 bg-indigo-700 text-white hover:bg-indigo-800 dark:bg-indigo-400 dark:text-indigo-950 dark:hover:bg-indigo-300">
                {published ? "Share" : "Publish"}
              </Button>
            )}
          </div>
        </div>
      </header>

      {error && <p role="alert" className="px-4 py-2 text-sm text-destructive">{error}</p>}

      {/* Main Content */}
      <motion.div
        key={builderMode}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="flex min-w-0 flex-1 flex-col"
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
