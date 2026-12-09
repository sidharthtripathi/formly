import { loadPublishedForm } from "@/lib/forms/public";
import { currentUser, json } from "@/lib/http";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const form = await loadPublishedForm(slug);
  if (!form) return json({ error: "Form not found" }, 404);
  if (form.accessMode === "AUTHENTICATED" && !(await currentUser())) return json({ error: "Sign in required" }, 401);
  if (form.status !== "published") return json({ error: "This form is not accepting responses." }, 409);
  return json({ data: form });
}
