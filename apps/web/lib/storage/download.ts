import { prisma } from "@/lib/db-server";
import { json } from "@/lib/http";
import { getR2SignedDownloadUrl, hasR2Config } from "@/lib/storage/r2";

export const attachmentDownloadFields = {
  storageKey: true,
  fileName: true,
  content: true,
} as const;

export async function downloadAttachment(attachment: {
  storageKey: string;
  fileName: string;
  content: Uint8Array | null;
}) {
  const local = attachment.content ?? (await prisma.localUpload.findUnique({
    where: { storageKey: attachment.storageKey },
    select: { content: true },
  }))?.content;

  if (local) {
    const filename = encodeURIComponent(attachment.fileName.toWellFormed()).replace(/['()*]/g, (char) =>
      `%${char.charCodeAt(0).toString(16)}`
    );
    return new Response(new Uint8Array(local), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${filename}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
      },
    });
  }

  if (!hasR2Config()) return json({ error: "File not found" }, 404);
  return Response.redirect(await getR2SignedDownloadUrl(attachment.storageKey), 307);
}
