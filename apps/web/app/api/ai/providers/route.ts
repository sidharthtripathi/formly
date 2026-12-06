import { prisma } from "@/lib/db-server";
import { AI_PROVIDERS, providerById } from "@/lib/ai/providers";
import { serverHasKey } from "@/lib/ai/resolve";
import { currentUser, json } from "@/lib/http";
import { encryptSecret } from "@/lib/secrets";

export async function GET() {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const connections = await prisma.aiConnection.findMany({ where: { userId: user.id } });
  const saved = new Set(connections.map((item) => item.provider));

  return json({
    preferred: user.preferredAiProvider,
    providers: AI_PROVIDERS.map((provider) => ({
      id: provider.id,
      name: provider.name,
      model: provider.model,
      signupUrl: provider.signupUrl,
      keyHint: provider.keyHint,
      serverKey: serverHasKey(provider.id),
      userKey: saved.has(provider.id),
    })),
  });
}

export async function PUT(request: Request) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const body = await request.json().catch(() => null);
  const provider = providerById(typeof body?.provider === "string" ? body.provider : "");
  if (!provider) return json({ error: "Unknown provider" }, 400);

  const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
  const model = typeof body?.model === "string" && body.model.trim() ? body.model.trim() : null;

  if (apiKey) {
    await prisma.aiConnection.upsert({
      where: { userId_provider: { userId: user.id, provider: provider.id } },
      create: { userId: user.id, provider: provider.id, apiKeyEnc: encryptSecret(apiKey), model },
      update: { apiKeyEnc: encryptSecret(apiKey), ...(model ? { model } : {}) },
    });
  } else if (model) {
    await prisma.aiConnection.updateMany({
      where: { userId: user.id, provider: provider.id },
      data: { model },
    });
  }

  if (body?.preferred === true || user.preferredAiProvider == null) {
    await prisma.user.update({
      where: { id: user.id },
      data: { preferredAiProvider: provider.id },
    });
  }

  return json({ success: true });
}

export async function DELETE(request: Request) {
  const user = await currentUser();
  if (!user) return json({ error: "Unauthorized" }, 401);
  const provider = new URL(request.url).searchParams.get("provider");
  if (!provider || !providerById(provider)) return json({ error: "Unknown provider" }, 400);
  await prisma.aiConnection.deleteMany({ where: { userId: user.id, provider } });
  if (user.preferredAiProvider === provider) {
    await prisma.user.update({ where: { id: user.id }, data: { preferredAiProvider: null } });
  }
  return json({ success: true });
}
