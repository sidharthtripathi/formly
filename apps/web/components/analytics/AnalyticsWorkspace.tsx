"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { WidgetCard, type WidgetItem } from "./WidgetCard";
import { authedFetch } from "@/lib/api-helpers";
import { useUser, useCreateStripeCheckout } from "@/hooks/useUser";
import { cn } from "@/lib/utils";
import { Send, Sparkles, Lock, Loader2, Columns2, Rows2, X } from "lucide-react";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

interface AnalyticsWorkspaceProps {
  formId: string;
  formTitle?: string;
  domainProfile?: {
    domain: string;
    entityLabel: string;
    suggestedPrompts: string[];
  } | null;
}

export function AnalyticsWorkspace({
  formId,
  formTitle,
  domainProfile: initialProfile,
}: AnalyticsWorkspaceProps) {
  const queryClient = useQueryClient();
  const { data: user } = useUser();
  const createCheckout = useCreateStripeCheckout();

  const isPro = user?.plan === "PRO";
  const [layout, setLayout] = useState<"side-by-side" | "stacked">("side-by-side");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [chatError, setChatError] = useState("");
  const [draftWidgets, setDraftWidgets] = useState<WidgetItem[]>([]);
  const [refineTarget, setRefineTarget] = useState<WidgetItem | null>(null);
  const [profile, setProfile] = useState(initialProfile ?? null);

  const { data: pinnedWidgets = [] } = useQuery({
    queryKey: ["widgets", formId],
    queryFn: async () => {
      const res = await authedFetch<{ data: WidgetItem[] }>(`/api/forms/${formId}/widgets`);
      return res.data;
    },
    enabled: Boolean(formId && isPro),
  });

  useEffect(() => {
    if (!isPro || profile || !formId) return;
    authedFetch<{ data: NonNullable<AnalyticsWorkspaceProps["domainProfile"]> }>(
      `/api/forms/${formId}/profile`,
      { method: "POST" }
    )
      .then((res) => setProfile(res.data))
      .catch(() => {
        // Non-blocking background profiler
      });
  }, [formId, isPro, profile]);

  const handleAsk = async (promptText?: string) => {
    const text = (promptText ?? question).trim();
    if (!text || isAsking) return;

    setChatError("");
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", content: text },
    ]);
    if (!promptText) setQuestion("");
    setIsAsking(true);

    try {
      const res = await authedFetch<{
        data: {
          text: string;
          widgetDraft?: {
            title: string;
            componentType: WidgetItem["componentType"];
            querySpec: WidgetItem["querySpec"];
            uiSpec: WidgetItem["uiSpec"];
            data: WidgetItem["cachedSnapshot"];
          } | null;
        };
      }>(`/api/forms/${formId}/analyst`, {
        method: "POST",
        body: JSON.stringify({
          question: text,
          targetWidget: refineTarget
            ? {
                id: refineTarget.id,
                title: refineTarget.title,
                componentType: refineTarget.componentType,
                querySpec: refineTarget.querySpec,
              }
            : undefined,
        }),
      });

      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: "assistant", content: res.data.text },
      ]);

      if (res.data.widgetDraft) {
        const draft: WidgetItem = {
          id: `draft-${crypto.randomUUID()}`,
          isDraft: true,
          title: res.data.widgetDraft.title,
          componentType: res.data.widgetDraft.componentType,
          querySpec: res.data.widgetDraft.querySpec,
          uiSpec: res.data.widgetDraft.uiSpec,
          refreshMode: "STATIC",
          cachedSnapshot: res.data.widgetDraft.data,
        };
        setDraftWidgets((prev) => [draft, ...prev]);
        setRefineTarget(null);
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Could not run analysis");
    } finally {
      setIsAsking(false);
    }
  };

  const handlePinWidget = async (draft: WidgetItem) => {
    await authedFetch(`/api/forms/${formId}/widgets`, {
      method: "POST",
      body: JSON.stringify({
        title: draft.title,
        componentType: draft.componentType,
        querySpec: draft.querySpec,
        uiSpec: draft.uiSpec,
        refreshMode: "STATIC",
        cachedSnapshot: draft.cachedSnapshot,
      }),
    });
    setDraftWidgets((prev) => prev.filter((w) => w.id !== draft.id));
    await queryClient.invalidateQueries({ queryKey: ["widgets", formId] });
  };

  const handleDiscardWidget = async (widgetId: string) => {
    if (widgetId.startsWith("draft-")) {
      setDraftWidgets((prev) => prev.filter((w) => w.id !== widgetId));
      return;
    }
    await authedFetch(`/api/forms/${formId}/widgets/${widgetId}`, { method: "DELETE" });
    await queryClient.invalidateQueries({ queryKey: ["widgets", formId] });
  };

  const handleUpdateCadence = async (
    widgetId: string,
    refreshMode: "STATIC" | "SCHEDULED",
    refreshIntervalSec?: number
  ) => {
    await authedFetch(`/api/forms/${formId}/widgets/${widgetId}`, {
      method: "PATCH",
      body: JSON.stringify({ refreshMode, refreshIntervalSec }),
    });
    await queryClient.invalidateQueries({ queryKey: ["widgets", formId] });
  };

  if (!isPro) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-2">
              <Lock className="w-6 h-6 text-primary" />
            </div>
            <CardTitle>AI Analyst & Live Dashboards</CardTitle>
            <CardDescription>
              Upgrade to Formly Pro ($9/mo) to ask plain-English questions about{" "}
              {formTitle || "your form"} and pin live auto-refreshing charts to your dashboard.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Button
              onClick={async () => {
                const { url } = await createCheckout.mutateAsync();
                if (url) window.location.assign(url);
              }}
              disabled={createCheckout.isPending}
              className="w-full gap-2"
            >
              <Sparkles className="w-4 h-4" />
              {createCheckout.isPending ? "Opening checkout..." : "Upgrade to Formly Pro — $9/mo"}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const allWidgets = [...draftWidgets, ...pinnedWidgets];

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="px-4 py-2 border-b bg-muted/20 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-muted-foreground">
          {profile?.domain && (
            <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
              {profile.domain}
            </span>
          )}
          <span>{pinnedWidgets.length} pinned widget{pinnedWidgets.length === 1 ? "" : "s"}</span>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs gap-1.5"
          onClick={() => setLayout(layout === "side-by-side" ? "stacked" : "side-by-side")}
        >
          {layout === "side-by-side" ? (
            <>
              <Rows2 className="w-3.5 h-3.5" />
              Stacked
            </>
          ) : (
            <>
              <Columns2 className="w-3.5 h-3.5" />
              Side-by-Side
            </>
          )}
        </Button>
      </div>

      {/* Artifact-First Canvas + Docked AI Analyst Panel */}
      <div
        className={cn(
          "flex-1 flex overflow-hidden",
          layout === "stacked" ? "flex-col" : "flex-row"
        )}
      >
        {/* External Analytics Canvas */}
        <div className="flex-1 overflow-auto p-6 bg-muted/20">
          {allWidgets.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3">
              <Sparkles className="w-8 h-8 text-primary/60" />
              <h2 className="text-lg font-semibold">Your Analytics Canvas</h2>
              <p className="text-sm text-muted-foreground">
                Ask the AI Analyst a question to generate charts, KPIs, or breakdown tables. Pin
                the ones you want to keep as frozen snapshots or live auto-refreshing widgets.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {allWidgets.map((widget) => (
                <WidgetCard
                  key={widget.id}
                  formId={formId}
                  widget={widget}
                  isRefineTarget={refineTarget?.id === widget.id}
                  onPin={widget.isDraft ? handlePinWidget : undefined}
                  onDiscard={handleDiscardWidget}
                  onSelectRefine={(w) =>
                    setRefineTarget((prev) => (prev?.id === w.id ? null : w))
                  }
                  onUpdateCadence={handleUpdateCadence}
                />
              ))}
            </div>
          )}
        </div>

        {/* Docked AI Analyst Control Panel */}
        <div
          className={cn(
            "flex flex-col bg-background",
            layout === "stacked" ? "h-72 border-t" : "w-96 border-l"
          )}
        >
          <div className="flex-1 overflow-auto p-4 space-y-3">
            {messages.length === 0 && profile?.suggestedPrompts?.length ? (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Suggested questions for {profile.entityLabel}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {profile.suggestedPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleAsk(prompt)}
                      className="text-left text-xs px-2.5 py-1.5 rounded-md border bg-muted/40 hover:bg-muted transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  "flex",
                  msg.role === "user" ? "justify-end" : "justify-start"
                )}
              >
                <div
                  className={cn(
                    "max-w-[90%] rounded-lg px-3 py-2 text-sm",
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground"
                  )}
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {isAsking && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Analyzing form responses...
              </div>
            )}
            {chatError && <p className="text-xs text-destructive">{chatError}</p>}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAsk();
            }}
            className="p-3 border-t space-y-2"
          >
            {refineTarget && (
              <div className="flex items-center justify-between text-xs bg-primary/10 text-primary px-2 py-1 rounded">
                <span>Refining: {refineTarget.title}</span>
                <button type="button" onClick={() => setRefineTarget(null)}>
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            <div className="flex gap-2">
              <Input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about your responses..."
                disabled={isAsking}
              />
              <Button type="submit" size="icon" disabled={isAsking || !question.trim()}>
                <Send className="w-4 h-4" />
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
