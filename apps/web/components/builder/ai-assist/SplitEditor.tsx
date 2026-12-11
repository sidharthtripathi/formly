"use client";

import { Loader2, Check, Undo2 } from "lucide-react";
import { PromptPanel } from "./PromptPanel";
import { FormPreview } from "./FormPreview";
import { Button } from "@/components/ui/button";
import { useFormStore } from "@/stores/formStore";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

interface SplitEditorProps {
  initialMessage?: string | null;
  isLocked?: boolean;
  generationError?: string | null;
}

export function SplitEditor({ initialMessage, isLocked = false, generationError }: SplitEditorProps) {
  const {
    schema,
    selectedFieldId,
    selectField,
    isGenerating,
    splitLayout,
    pendingAiSnapshot,
    keepAiEdit,
    undoAiEdit,
  } = useFormStore();

  const isStacked = splitLayout === "stacked";

  return (
    <div className={cn("flex min-w-0 flex-1 flex-col lg:h-[calc(100dvh-4rem)]", !isStacked && "lg:flex-row")}>
      {/* Controls / AI Chat Panel */}
      <div
        className={cn(
          "flex h-96 min-w-0 flex-col border-b bg-background",
          isStacked ? "lg:h-2/5 lg:min-h-64" : "lg:h-auto lg:w-2/5 lg:border-b-0 lg:border-r"
        )}
      >
        <PromptPanel initialMessage={initialMessage} isLocked={isLocked} generationError={generationError} />
      </div>

      {/* Live Preview */}
      <div className="relative min-w-0 flex-1 overflow-auto bg-muted/30">
        {pendingAiSnapshot && !isGenerating && (
          <div className="sticky top-3 z-40 mx-auto max-w-md px-4">
            <div className="flex items-center justify-between gap-3 rounded-lg border bg-background/95 px-3 py-2 shadow-md backdrop-blur">
              <span className="text-xs font-medium text-foreground">AI changes applied</span>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="default" className="h-7 text-xs gap-1" onClick={keepAiEdit}>
                  <Check className="w-3 h-3" />
                  Keep
                </Button>
                <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={undoAiEdit}>
                  <Undo2 className="w-3 h-3" />
                  Undo
                </Button>
              </div>
            </div>
          </div>
        )}

        <FormPreview
          schema={schema}
          onFieldClick={(fieldId) => selectField(fieldId)}
          selectedFieldId={selectedFieldId}
          isEditable={false}
          isLocked={isLocked || isGenerating}
        />

        {/* Loading Overlay */}
        <AnimatePresence>
          {isGenerating && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-50 flex items-center justify-center bg-background/40 backdrop-blur-[1.5px]"
            >
              <div className="flex flex-col items-center gap-3 p-6 bg-background/80 rounded-xl border shadow-sm backdrop-blur-md">
                <Loader2 className="w-8 h-8 text-primary animate-spin" />
                <p className="font-medium text-sm text-foreground">
                  AI is updating your form...
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
