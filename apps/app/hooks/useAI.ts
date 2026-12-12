import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { FormSchema } from "@formly/shared/types/form-schema";
import { useFormStore } from "@/stores/formStore";
import { authedFetch } from "@/lib/api-helpers";

function useAiRequest() {
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => () => active.current?.abort(), []);

  const run = useCallback(async (endpoint: string, body: object, source: FormSchema | null) => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setIsGenerating(true);
    setError(null);
    try {
      const { data } = await authedFetch<{ data: FormSchema }>(endpoint, {
        method: "POST", signal: controller.signal, body: JSON.stringify(body),
      });
      if (controller.signal.aborted) return;
      if (useFormStore.getState().schema !== source) {
        setError("The draft changed while AI was working. Send the request again to edit the current draft.");
        return;
      }
      useFormStore.getState().applyAiSchema(data);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "AI request failed.");
    } finally {
      void queryClient.invalidateQueries({ queryKey: ["user", "me"] });
      void queryClient.invalidateQueries({ queryKey: ["user", "credits"] });
      if (active.current === controller) {
        active.current = null;
        setIsGenerating(false);
      }
    }
  }, [queryClient]);

  const stop = useCallback(() => active.current?.abort(), []);
  return { run, stop, isGenerating, error };
}

export function useFormGeneration() {
  const request = useAiRequest();
  const { run } = request;
  const generate = useCallback((prompt: string) =>
    run("/api/ai/generate", { prompt }, useFormStore.getState().schema), [run]);
  return { ...request, generate };
}

export function useFormModification() {
  const request = useAiRequest();
  const modify = (prompt: string, currentSchema: FormSchema, selectedFieldIds?: string) =>
    request.run("/api/ai/modify", {
      prompt, currentSchema, selectedFieldIds: selectedFieldIds?.split(",").filter(Boolean),
    }, currentSchema);
  return { ...request, modify };
}
