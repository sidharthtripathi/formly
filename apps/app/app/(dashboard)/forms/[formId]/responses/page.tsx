"use client";

import { useState } from "react";
import type { FormResponse } from "@formly/shared/types/api";
import { useParams, useSearchParams } from "next/navigation";
import { useResponses, useExportResponses } from "@/hooks/useResponses";
import { useForm } from "@/hooks/useForms";
import { AnalyticsWorkspace } from "@/components/analytics/AnalyticsWorkspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Download, ChevronLeft, ChevronRight, Search, X, MessageSquare, Sparkles, Star } from "lucide-react";
import Link from "next/link";

export default function ResponsesPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const formId = params.formId as string;
  const [tabOverride, setTabOverride] = useState<"responses" | "analysis" | null>(null);
  const activeTab = tabOverride ?? (searchParams.get("tab") === "analysis" ? "analysis" : "responses");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [selectedResponse, setSelectedResponse] = useState<FormResponse | null>(null);

  const formResult = useForm(formId);
  const formData = formResult.data;
  const { data: responsesData, isLoading } = useResponses(formId, page);
  const exportResponses = useExportResponses();

  const total = responsesData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / (responsesData?.limit ?? 20)));
  const responses = (responsesData?.data ?? []).filter(({ answers }) =>
    !search.trim() || Object.values(answers).some((answer) => formatAnswer(answer).toLowerCase().includes(search.toLowerCase().trim()))
  );

  const schemaFields = formData?.schema?.fields || [];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="container mx-auto px-4 py-8 max-w-6xl"
    >
      {/* Header */}
      <motion.div
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="flex items-center justify-between mb-8"
      >
        <div className="flex items-center gap-4">
          <Link
            href={`/builder/${formId}`}
            className="p-2 hover:bg-muted rounded-md transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold">{formData?.title || "Responses"}</h1>
            <p className="text-sm text-muted-foreground">
              {total > 0 ? `${total} responses` : "No responses yet"}
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          onClick={() => exportResponses.mutate(formId)}
          disabled={exportResponses.isPending || total === 0}
        >
          <Download className="w-4 h-4 mr-2" />
          Export CSV
        </Button>
      </motion.div>

      {/* Responses & AI Analysis Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(value) => setTabOverride(value === "analysis" ? "analysis" : "responses")}
        className="space-y-6"
      >
        <TabsList>
          <TabsTrigger value="responses">
            <MessageSquare className="w-4 h-4" />
            Responses
          </TabsTrigger>
          <TabsTrigger value="analysis">
            <Sparkles className="w-4 h-4" />
            AI Analysis
          </TabsTrigger>
        </TabsList>

        <TabsContent value="responses" className="space-y-6">
          {/* Filters */}
          <div className="flex gap-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search this page…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          {/* Responses Table */}
          <Card>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="p-8 text-center text-muted-foreground">
                  Loading responses...
                </div>
              ) : responses.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">
                  <MessageSquare className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p className="text-lg font-medium mb-2">No responses yet</p>
                  <p>Share your form to start collecting responses.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b bg-muted/50">
                        <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider w-12">#</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Submitted</th>
                        {schemaFields.slice(0, 4).map((field) => (
                          <th key={field.id} className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                            {field.label}
                          </th>
                        ))}
                        {schemaFields.length > 4 && (
                          <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                            +{schemaFields.length - 4} more
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {responses.map((response, idx: number) => (
                        <motion.tr
                          key={response.id}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: idx * 0.03 }}
                          className="hover:bg-muted/50 cursor-pointer transition-colors"
                          onClick={() => setSelectedResponse(response)}
                        >
                          <td className="px-4 py-3 text-sm text-muted-foreground">
                            {(page - 1) * 20 + idx + 1}
                          </td>
                          <td className="px-4 py-3 text-sm">
                            {new Date(response.submittedAt).toLocaleDateString()}
                          </td>
                          {schemaFields.slice(0, 4).map((field) => {
                            const answer = response.answers?.[field.id];
                            const displayValue = formatAnswer(answer);
                            if (field.type === "rating") {
                              return (
                                <td key={field.id} className="px-4 py-3 text-sm truncate max-w-[200px]">
                                  <div className="flex items-center gap-1">
                                    <Star className="w-4 h-4 text-primary fill-primary" />
                                    <span>{displayValue}</span>
                                  </div>
                                </td>
                              );
                            }
                            return (
                              <td key={field.id} className="px-4 py-3 text-sm truncate max-w-[200px]">
                                {displayValue}
                              </td>
                            );
                          })}
                          {schemaFields.length > 4 && <td className="px-4 py-3 text-sm text-muted-foreground">...</td>}
                        </motion.tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Page {page} of {totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                >
                  <ChevronLeft className="w-4 h-4 mr-1" />
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                >
                  Next
                  <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="analysis">
          <div className="flex min-h-[34rem] h-[calc(100dvh-14rem)] flex-col overflow-hidden rounded-xl border bg-background">
            <AnalyticsWorkspace
              formId={formId}
              formTitle={formData?.title}
              domainProfile={formData?.domainProfile}
            />
          </div>
        </TabsContent>
      </Tabs>

      {/* Response Detail Drawer */}
      <AnimatePresence>
        {selectedResponse && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end"
          >
            <div
              className="absolute inset-0 bg-black/50"
              onClick={() => setSelectedResponse(null)}
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="relative w-full max-w-md bg-background border-l overflow-auto"
            >
              <div className="sticky top-0 bg-background border-b p-4 flex items-center justify-between">
                <h3 className="font-semibold">Response Details</h3>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setSelectedResponse(null)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
              <div className="p-4 space-y-4">
                <div className="text-sm text-muted-foreground">
                  Submitted {new Date(selectedResponse.submittedAt as string).toLocaleString()}
                </div>
                {schemaFields.map((field) => {
                  const answer = (selectedResponse.answers as Record<string, unknown>)?.[field.id];
                  const attachment = selectedResponse.attachments?.find((file) => file.fieldId === field.id);
                  return (
                    <div key={field.id} className="space-y-1">
                      <label className="text-sm font-medium text-muted-foreground">
                        {field.label}
                      </label>
                      <div className="text-sm">
                        {attachment
                          ? <a className="underline" href={`/api/uploads/${attachment.id}`}>{attachment.fileName}</a>
                          : formatAnswer(answer)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function formatAnswer(answer: unknown): string {
  if (answer == null) return "–";
  if (Array.isArray(answer)) return answer.map(formatAnswer).join(", ");
  if (typeof answer === "object") return JSON.stringify(answer);
  return String(answer);
}
