import type { ResolvedAi } from "./resolve";

export async function* streamText(
  resolved: ResolvedAi,
  system: string,
  user: string
): AsyncGenerator<string> {
  if (resolved.provider.kind === "anthropic") {
    yield* streamAnthropic(resolved, system, user);
    return;
  }
  yield* streamOpenAI(resolved, system, user);
}

async function* streamOpenAI(
  resolved: ResolvedAi,
  system: string,
  user: string
): AsyncGenerator<string> {
  const url = `${resolved.provider.baseURL.replace(/\/$/, "")}/chat/completions`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resolved.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: resolved.model,
      stream: true,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });

  if (!response.ok || !response.body) {
    const detail = await response.text().catch(() => "");
    throw new Error(detail.slice(0, 300) || `${resolved.provider.name} request failed (${response.status})`);
  }

  yield* readSse(response, (json) => {
    const text = json.choices?.[0]?.delta?.content;
    return typeof text === "string" ? text : "";
  });
}

async function* streamAnthropic(
  resolved: ResolvedAi,
  system: string,
  user: string
): AsyncGenerator<string> {
  const response = await fetch(`${resolved.provider.baseURL.replace(/\/$/, "")}/v1/messages`, {
    method: "POST",
    headers: {
      "x-api-key": resolved.apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: resolved.model,
      max_tokens: 8192,
      stream: true,
      system,
      messages: [{ role: "user", content: user }],
    }),
  });

  if (!response.ok || !response.body) {
    const detail = await response.text().catch(() => "");
    throw new Error(detail.slice(0, 300) || `${resolved.provider.name} request failed (${response.status})`);
  }

  yield* readSse(response, (json) => {
    const text = json.delta?.text;
    return typeof text === "string" ? text : "";
  });
}

async function* readSse(
  response: Response,
  pick: (json: Record<string, any>) => string
): AsyncGenerator<string> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      try {
        const text = pick(JSON.parse(data));
        if (text) yield text;
      } catch {
        // Partial JSON lines are ignored.
      }
    }
  }
}

export function sseResponse(
  run: (send: (event: string, data: unknown) => void) => Promise<void>
) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      try {
        await run(send);
      } catch (error) {
        const message = error instanceof Error ? error.message : "AI request failed";
        send("error", { error: message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
