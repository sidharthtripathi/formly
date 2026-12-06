"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authedFetch } from "@/lib/api-helpers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface ProviderRow {
  id: string;
  name: string;
  model: string;
  signupUrl: string;
  keyHint: string;
  serverKey: boolean;
  userKey: boolean;
}

export default function AiSettingsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["ai-providers"],
    queryFn: () => authedFetch<{ preferred: string | null; providers: ProviderRow[] }>("/api/ai/providers"),
  });
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");

  const save = useMutation({
    mutationFn: (body: { provider: string; apiKey?: string; preferred?: boolean }) =>
      authedFetch("/api/ai/providers", { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: () => {
      setMessage("Saved.");
      setKeys({});
      queryClient.invalidateQueries({ queryKey: ["ai-providers"] });
      queryClient.invalidateQueries({ queryKey: ["user", "credits"] });
    },
    onError: (error: Error) => setMessage(error.message),
  });

  const remove = useMutation({
    mutationFn: (provider: string) => authedFetch(`/api/ai/providers?provider=${provider}`, { method: "DELETE" }),
    onSuccess: () => {
      setMessage("Removed your key.");
      queryClient.invalidateQueries({ queryKey: ["ai-providers"] });
    },
    onError: (error: Error) => setMessage(error.message),
  });

  return (
    <div className="max-w-2xl mx-auto p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">AI providers</h1>
        <p className="text-sm text-muted-foreground mt-2">
          Form generation uses an API key. Paste your own, or use a key already set on this server.
          Signing in with Google or GitHub logs you into Formly. It does not grant Grok, ChatGPT, Claude, or Gemini quota.
        </p>
      </div>
      {message && <p className="text-sm">{message}</p>}
      {isLoading && <p className="text-sm text-muted-foreground">Loading providers…</p>}
      {data?.providers.map((provider) => (
        <Card key={provider.id}>
          <CardHeader>
            <CardTitle className="text-lg flex items-center justify-between">
              {provider.name}
              {data.preferred === provider.id && <span className="text-xs font-normal text-muted-foreground">Selected</span>}
            </CardTitle>
            <CardDescription>
              {provider.keyHint}. Default model {provider.model}.{" "}
              <a className="underline" href={provider.signupUrl} target="_blank" rel="noreferrer">
                Get a key
              </a>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              {provider.userKey ? "Your key is saved." : "No personal key saved."}{" "}
              {provider.serverKey ? "This server also has a key." : "This server has no key for this provider."}
            </p>
            <Input
              type="password"
              placeholder="Paste API key"
              value={keys[provider.id] ?? ""}
              onChange={(event) => setKeys((current) => ({ ...current, [provider.id]: event.target.value }))}
              autoComplete="off"
            />
            <div className="flex gap-2">
              <Button
                type="button"
                onClick={() => save.mutate({ provider: provider.id, apiKey: keys[provider.id], preferred: true })}
                disabled={!keys[provider.id]?.trim() || save.isPending}
              >
                Save and use
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => save.mutate({ provider: provider.id, preferred: true })}
                disabled={save.isPending || (!provider.userKey && !provider.serverKey)}
              >
                Use this provider
              </Button>
              {provider.userKey && (
                <Button type="button" variant="outline" onClick={() => remove.mutate(provider.id)}>
                  Remove my key
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
