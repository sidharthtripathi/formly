import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from "@tanstack/react-query";
import type { FormResponse } from "@formly/shared/types/api";
import { authedFetch } from "@/lib/api-helpers";

export function useResponses(formId: string, page = 1) {
  return useQuery({
    queryKey: ["responses", formId, { page }],
    queryFn: async () => {
      const data = await authedFetch<{ data: FormResponse[]; page: number; limit: number; total: number }>(`/api/forms/${formId}/responses?page=${page}`);
      return data;
    },
    enabled: !!formId,
    retry: false,
  });
}

export function useInfiniteResponses(formId: string) {
  return useInfiniteQuery({
    queryKey: ["responses", formId],
    queryFn: async ({ pageParam = 1 }) => {
      const data = await authedFetch<{ data: FormResponse[]; page: number; limit: number; total: number }>(`/api/forms/${formId}/responses?page=${pageParam}`);
      return data;
    },
    getNextPageParam: (lastPage) => {
      return lastPage.page * lastPage.limit < lastPage.total ? lastPage.page + 1 : undefined;
    },
    initialPageParam: 1,
    enabled: !!formId,
    retry: false,
  });
}

export function useSubmitResponse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ formId, answers, metadata }: { formId: string; answers: Record<string, unknown>; metadata?: Record<string, unknown> }) => {
      const plainAnswers: Record<string, unknown> = {};
      const multipart = new FormData();
      let hasFiles = false;
      for (const [fieldId, value] of Object.entries(answers)) {
        if (value instanceof File) {
          multipart.append(`attachment:${fieldId}`, value);
          hasFiles = true;
        } else {
          Object.defineProperty(plainAnswers, fieldId, { value, enumerable: true });
        }
      }
      multipart.set("answers", JSON.stringify(plainAnswers));
      const res = await fetch(`/api/forms/${formId}/responses`, {
        method: "POST",
        headers: hasFiles ? undefined : { "Content-Type": "application/json" },
        credentials: "include",
        body: hasFiles ? multipart : JSON.stringify({ answers: plainAnswers, metadata }),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({ error: "Failed to submit response" }));
        throw new Error(error.error || `HTTP ${res.status}`);
      }
      const data = await res.json();
      return data;
    },
    onSuccess: (_, { formId }) => {
      queryClient.invalidateQueries({ queryKey: ["responses", formId] });
    },
  });
}

export function useExportResponses() {
  return useMutation({
    mutationFn: async (formId: string) => {
      const response = await fetch(`/api/forms/${formId}/responses/export`, {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Failed to export responses");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `responses-${formId}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      return { success: true };
    },
  });
}
