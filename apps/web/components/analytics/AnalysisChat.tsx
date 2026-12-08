"use client";

import { useState, useRef, useEffect } from "react";
import { useUser } from "@/hooks/useUser";
import { authedFetch } from "@/lib/api-helpers";
import { ChartRenderer } from "./ChartRenderer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, Loader2, Lock, X, Bot, User } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChartSpec } from "./ChartRenderer";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  chartSpec?: ChartSpec;
  timestamp: Date;
}

interface AnalysisChatProps {
  formId: string;
}

export function AnalysisChat({ formId }: AnalysisChatProps) {
  const { data: user, isLoading } = useUser();
  if (isLoading) return <p className="p-6">Loading analysis…</p>;

  const isPro = user?.plan === "pro";

  if (!isPro) {
    return <ProUpsell />;
  }

  return <AnalysisChatContent formId={formId} />;
}

function ProUpsell() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const checkout = async () => {
    setPending(true);
    setError("");
    try {
      const { url } = await authedFetch<{ url: string }>("/api/stripe/create-checkout", { method: "POST" });
      window.location.assign(url);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not start checkout.");
      setPending(false);
    }
  };
  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-center space-y-4 max-w-md p-8">
        <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto">
          <Lock className="w-8 h-8 text-muted-foreground" />
        </div>
        <h2 className="text-xl font-semibold">Pro Feature</h2>
        <p className="text-muted-foreground">
          AI-powered analysis and conversational charts are available on the Pro plan.
        </p>
        <Button onClick={checkout} disabled={pending}>{pending ? "Opening checkout…" : "Upgrade to Pro"}</Button>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
    </div>
  );
}

function AnalysisChatContent({ formId }: AnalysisChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [chartSpec, setChartSpec] = useState<ChartSpec | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: input,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const { data: { text, chart } } = await authedFetch<{ data: { text: string; chart?: ChartSpec } }>(
        `/api/forms/${formId}/analysis`, {
          method: "POST", body: JSON.stringify({ question: userMessage.content }),
        }
      );

      const assistantMessage: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: text,
        chartSpec: chart || undefined,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, assistantMessage]);
      setChartSpec(chart ?? null);
    } catch (error) {
      const errorMessage: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: error instanceof Error ? error.message : "Could not analyze responses.",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-57px)]">
      {/* Messages */}
      <div className="flex-1 overflow-auto p-4 space-y-4">
        {messages.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            <p className="text-lg font-medium">AI Analysis</p>
            <p className="text-sm mt-2">
              Ask questions about your form responses in natural language.
            </p>
            <div className="mt-6 space-y-2 text-sm text-left max-w-md mx-auto">
              <p className="text-muted-foreground">Try asking:</p>
              <ul className="list-disc list-inside space-y-1">
                <li>What is the average rating?</li>
                <li>Show me a pie chart of response categories</li>
                <li>What percentage of responses are from last week?</li>
              </ul>
            </div>
          </div>
        )}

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
                "max-w-[70%] rounded-lg px-4 py-3 text-sm",
                msg.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted"
              )}
            >
              <div className="flex items-center gap-1 text-xs opacity-70 mb-1">
                {msg.role === "assistant" ? (
                  <Bot className="w-3 h-3" />
                ) : (
                  <User className="w-3 h-3" />
                )}
                <span>
                  {msg.timestamp.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <p className="whitespace-pre-wrap">{msg.content}</p>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-muted rounded-lg px-4 py-3 text-sm flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Analyzing your responses...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Chart Display */}
      {chartSpec && (
        <div className="px-4 pb-4">
          <ChartRenderer chartSpec={chartSpec} className="max-w-xl mx-auto" />
          <button
            onClick={() => setChartSpec(null)}
            className="mt-2 text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 mx-auto"
          >
            <X className="w-3 h-3" />
            Dismiss chart
          </button>
        </div>
      )}

      {/* Input */}
      <div className="p-4 border-t">
        <div className="flex gap-2 max-w-3xl mx-auto">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about your responses..."
            disabled={isLoading}
            className="flex-1"
          />
          <Button onClick={handleSend} disabled={isLoading || !input.trim()}>
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
