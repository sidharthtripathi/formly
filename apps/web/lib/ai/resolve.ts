import { prisma } from "@/lib/db-server";
import { decryptSecret } from "@/lib/secrets";
import { AI_PROVIDERS, providerById, type AiProviderDef } from "./providers";

export interface ResolvedAi {
  provider: AiProviderDef;
  apiKey: string;
  model: string;
  source: "user" | "server";
}

function serverKey(provider: AiProviderDef) {
  const value = process.env[provider.env]?.trim();
  return value || null;
}

function modelFor(provider: AiProviderDef, override?: string | null) {
  return override?.trim() || process.env[provider.modelEnv]?.trim() || provider.model;
}

export function serverHasKey(providerId: string) {
  const provider = providerById(providerId);
  return provider ? Boolean(serverKey(provider)) : false;
}

export async function resolveAi(userId: string): Promise<ResolvedAi | { error: string }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { aiConnections: true },
  });
  if (!user) return { error: "User not found" };

  const preferred = user.preferredAiProvider;
  if (preferred) {
    const provider = providerById(preferred);
    if (!provider) return { error: "That AI provider is not supported" };
    const connection = user.aiConnections.find((item) => item.provider === preferred);
    if (connection) {
      return {
        provider,
        apiKey: decryptSecret(connection.apiKeyEnc),
        model: modelFor(provider, connection.model),
        source: "user",
      };
    }
    const key = serverKey(provider);
    if (key) {
      return { provider, apiKey: key, model: modelFor(provider), source: "server" };
    }
    return {
      error: `${provider.name} is selected, but no API key is saved for it and the server has none.`,
    };
  }

  for (const connection of user.aiConnections) {
    const provider = providerById(connection.provider);
    if (!provider) continue;
    return {
      provider,
      apiKey: decryptSecret(connection.apiKeyEnc),
      model: modelFor(provider, connection.model),
      source: "user",
    };
  }

  for (const provider of AI_PROVIDERS) {
    const key = serverKey(provider);
    if (key) {
      return { provider, apiKey: key, model: modelFor(provider), source: "server" };
    }
  }

  return {
    error: "No AI provider is connected. Open Settings → AI and add a provider API key.",
  };
}
