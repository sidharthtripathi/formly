import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from "@tanstack/react-query";
import { authedFetch } from "@/lib/api-helpers";

export function useResponses(formId: string, page = 1) {
  return useQuery({
    queryKey: ["responses", formId, { page }],
    queryFn: async () => {
      const data = await authedFetch<{ data: unknown[]; page: number; limit: number }>(`/api/forms/${formId}/responses?page=${page}`);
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
      const data = await authedFetch<{ data: unknown[]; page: number; limit: number }>(`/api/forms/${formId}/responses?page=${pageParam}`);
      return data;
    },
    getNextPageParam: (lastPage) => {
      if ((lastPage as any).data?.length < 20) return undefined;
      return ((lastPage as any).page || 1) + 1;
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
      // Submit response is public - no auth needed
      const res = await fetch(`/api/forms/${formId}/responses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ answers, metadata }),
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
      // Call proxy route directly - browser sends NextAuth cookie to Next.js same-origin
      // Proxy extracts user ID and forwards to Express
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
