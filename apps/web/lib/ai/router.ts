import { createOpenAI } from "@ai-sdk/openai";

export const PRIMARY_AI_MODEL = "qwen/qwen3.8-flash";
export const FALLBACK_AI_MODEL = "google/gemini-3.8-flash";

export const FORM_AI_MAX_OUTPUT_TOKENS = 2500;
export const ANALYTICS_AI_MAX_OUTPUT_TOKENS = 1200;

function getOpenRouterClient() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured on the server");
  }
  return createOpenAI({
    apiKey,
    baseURL: process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1",
    headers: {
      "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL ?? "https://formly.app",
      "X-Title": "Formly",
    },
  });
}

export function getPrimaryModel() {
  return getOpenRouterClient().chat(PRIMARY_AI_MODEL);
}

export function getFallbackModel() {
  return getOpenRouterClient().chat(FALLBACK_AI_MODEL);
}

export async function withModelFallback<T>(
  run: (model: ReturnType<typeof getPrimaryModel>) => Promise<T>
): Promise<T> {
  try {
    return await run(getPrimaryModel());
  } catch (err) {
    console.warn("Primary AI model failed, falling back to Gemini 3.8 Flash:", err instanceof Error ? err.message : err);
    return await run(getFallbackModel());
  }
}
