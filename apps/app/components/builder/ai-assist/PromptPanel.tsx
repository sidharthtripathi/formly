"use client";

import { useState, useRef, useEffect } from "react";
import { useFormStore } from "@/stores/formStore";
import { useUser } from "@/hooks/useUser";
import { useFormModification } from "@/hooks/useAI";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Send, Square, Loader2, X, Bot, User } from "lucide-react";

interface PromptPanelProps {
  initialMessage?: string | null;
  isLocked?: boolean;
  generationError?: string | null;
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  targetLabel?: string;
  timestamp: Date;
}

export function PromptPanel({ initialMessage, isLocked = false, generationError }: PromptPanelProps) {
  const [messages, setMessages] = useState<Message[]>(() => initialMessage
    ? [{ id: "initial-message", role: "user", content: initialMessage, timestamp: new Date() }]
    : []);
  const [input, setInput] = useState("");
  const [usageError, setUsageError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { schema, selectedFieldId, selectField } = useFormStore();
  const { data: user } = useUser();
  const { modify, stop, isGenerating, error } = useFormModification();

  const hasActiveSubscription = user?.plan === "PRO" && user?.hasActiveSubscription !== false;
  const isUsageExhausted = Boolean(user?.isAiUsageExhausted);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, error, usageError]);

  const selectedField = selectedFieldId ? schema?.fields.find((f) => f.id === selectedFieldId) : undefined;

  const handleSend = () => {
    if (!input.trim() || isGenerating) return;

    if (!schema) return;

    if (user && !hasActiveSubscription) {
      setUsageError("AI features require an active Formly Pro subscription.");
      return;
    }

    if (isUsageExhausted) {
      setUsageError("Your monthly AI usage is over. Please wait until your usage resets next month.");
      return;
    }

    setUsageError(null);
    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: input,
      targetLabel: selectedField ? selectedField.label : undefined,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMessage]);

    modify(input, schema, selectedField?.id ?? "");
    setInput("");
    selectField(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Conversation History */}
      <div className="flex-1 overflow-auto p-4 space-y-4">
        {messages.length === 0 && !isLocked && (
          <div className="text-center text-muted-foreground text-sm mt-20">
            <p>Describe changes for the entire form, or click a field in the preview to target only that field.</p>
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
                "max-w-[85%] rounded-lg px-3 py-2 text-sm",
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
                {msg.role === "user" && msg.targetLabel && (
                  <span className="ml-1 rounded bg-primary-foreground/15 px-1.5 py-0.5 text-[10px]">
                    {msg.targetLabel}
                  </span>
                )}
              </div>
              <p className="whitespace-pre-wrap">{msg.content}</p>
            </div>
          </div>
        ))}
        {isGenerating && (
          <div className="flex justify-start">
            <div className="bg-muted rounded-lg px-3 py-2 text-sm flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>AI is editing your form...</span>
            </div>
          </div>
        )}
        {(error || usageError || generationError) && (
          <div role="alert" className="text-destructive text-sm p-2 bg-destructive/10 rounded">
            {error || usageError || generationError}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Prompt Scope */}
      {schema && (
        <div className="px-4 py-2 border-t flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground shrink-0">Target:</span>
          {selectedField ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-primary/10 text-primary rounded font-medium min-w-0">
              <span className="truncate">{selectedField.label}</span>
              <button
                type="button"
                aria-label="Clear selected field"
                onClick={() => selectField(null)}
                className="hover:text-primary/70 shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ) : (
            <span className="text-foreground font-medium truncate">
              Entire form
            </span>
          )}
        </div>
      )}

      {/* Input */}
      <div className="p-4 border-t space-y-2">
        {isLocked && isGenerating && (
          <div className="text-xs text-center text-muted-foreground mb-2">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              AI is generating your form...
            </span>
          </div>
        )}
        <div className="flex gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              selectedField
                ? `Describe changes for "${selectedField.label}"...`
                : "Describe changes for the entire form..."
            }
            disabled={isGenerating || isLocked}
            className="flex-1 min-w-0 min-h-[60px] resize-none rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="flex flex-col gap-1">
            {(isGenerating || isLocked) ? (
              <Button
                size="icon"
                variant="outline"
                onClick={stop}
                className="flex-shrink-0"
              >
                <Square className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                size="icon"
                onClick={handleSend}
                disabled={!input.trim()}
                className="flex-shrink-0"
              >
                <Send className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Press Enter to send, Shift+Enter for new line
        </p>
      </div>
    </div>
  );
}
