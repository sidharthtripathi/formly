export type ProviderKind = "openai" | "anthropic";

export interface AiProviderDef {
  id: string;
  name: string;
  kind: ProviderKind;
  env: string;
  modelEnv: string;
  baseURL: string;
  model: string;
  signupUrl: string;
  keyHint: string;
}

// OpenAI-compatible chat completions, plus Anthropic's messages API.
// A chat-app login (ChatGPT Plus, Claude.ai, and similar) is not an API key
// and cannot be used here. Each provider is connected with its own API key.
export const AI_PROVIDERS: AiProviderDef[] = [
  {
    id: "grok",
    name: "Grok",
    kind: "openai",
    env: "XAI_API_KEY",
    modelEnv: "XAI_MODEL",
    baseURL: "https://api.x.ai/v1",
    model: "grok-4.7",
    signupUrl: "https://console.x.ai",
    keyHint: "API key from the xAI console",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    kind: "anthropic",
    env: "DEEPSEEK_API_KEY",
    modelEnv: "DEEPSEEK_MODEL",
    baseURL: "https://api.deepseek.com/anthropic",
    model: "deepseek-flash",
    signupUrl: "https://platform.deepseek.com/api_keys",
    keyHint: "API key from the DeepSeek platform",
  },
  {
    id: "openai",
    name: "OpenAI",
    kind: "openai",
    env: "OPENAI_API_KEY",
    modelEnv: "OPENAI_MODEL",
    baseURL: "https://api.openai.com/v1",
    model: "gpt-4.1-mini",
    signupUrl: "https://platform.openai.com/api-keys",
    keyHint: "API key from the OpenAI platform, separate from a ChatGPT login",
  },
  {
    id: "anthropic",
    name: "Anthropic",
    kind: "anthropic",
    env: "ANTHROPIC_API_KEY",
    modelEnv: "ANTHROPIC_MODEL",
    baseURL: "https://api.anthropic.com",
    model: "claude-sonnet-4-5",
    signupUrl: "https://console.anthropic.com/settings/keys",
    keyHint: "API key from the Anthropic console, separate from a Claude.ai login",
  },
  {
    id: "gemini",
    name: "Gemini",
    kind: "openai",
    env: "GEMINI_API_KEY",
    modelEnv: "GEMINI_MODEL",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.5-flash",
    signupUrl: "https://aistudio.google.com/apikey",
    keyHint: "API key from Google AI Studio. A Google sign-in does not grant this.",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    kind: "openai",
    env: "OPENROUTER_API_KEY",
    modelEnv: "OPENROUTER_MODEL",
    baseURL: "https://openrouter.ai/api/v1",
    model: "openrouter/auto",
    signupUrl: "https://openrouter.ai/keys",
    keyHint: "One key that can route to many models",
  },
];

export function providerById(id: string) {
  return AI_PROVIDERS.find((provider) => provider.id === id) ?? null;
}
