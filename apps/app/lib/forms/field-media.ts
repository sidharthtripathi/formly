import type { FormField } from "@formly/shared/types/form-schema";

const fieldMediaTypes = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  mp4: "video/mp4",
  webm: "video/webm",
  ogv: "video/ogg",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  wav: "audio/wav",
  weba: "audio/webm",
} as const;

export const FIELD_MEDIA_ACCEPT = Object.values(fieldMediaTypes).join(",");
export const PAGE_BANNER_ACCEPT = Object.values(fieldMediaTypes).filter((mime) => mime.startsWith("image/")).join(",");
export const FIELD_MEDIA_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.[a-z0-9]{2,4}$/;

export function getFieldMediaItems(media: FormField["media"]) {
  if (!media) return [];
  return Array.isArray(media) ? media : [media];
}

export function getMediaExtension(mimeType: string) {
  const normalized = mimeType === "audio/x-wav" ? "audio/wav" : mimeType;
  return Object.entries(fieldMediaTypes).find(([, mime]) => mime === normalized)?.[0];
}

export function getFieldMediaMime(id: string) {
  if (!FIELD_MEDIA_ID.test(id)) return undefined;
  const extension = id.slice(id.lastIndexOf(".") + 1);
  return Object.hasOwn(fieldMediaTypes, extension) ? fieldMediaTypes[extension as keyof typeof fieldMediaTypes] : undefined;
}

export function fieldMediaPath(formId: string) {
  return `/api/forms/${encodeURIComponent(formId)}/media`;
}

export function fieldMediaStorageKey(formId: string, id: string) {
  return `field-media/${formId}/${id}`;
}

export function fieldMediaCookie(formId: string) {
  return `formly_media_${formId}`;
}
