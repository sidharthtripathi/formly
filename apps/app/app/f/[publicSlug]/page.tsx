import { notFound, redirect } from "next/navigation";
import { FormFiller } from "@/components/filler/FormFiller";
import { loadPublishedForm } from "@/lib/forms/public";
import { currentUser } from "@/lib/http";

export default async function PublicFormPage({ params }: { params: Promise<{ publicSlug: string }> }) {
  const { publicSlug } = await params;
  const form = await loadPublishedForm(publicSlug);
  if (!form) notFound();
  if (form.status === "published" && form.accessMode === "AUTHENTICATED" && !(await currentUser())) {
    redirect(`/login?callbackUrl=${encodeURIComponent(`/f/${publicSlug}`)}`);
  }
  return (
    <main className="min-h-screen bg-background">
      <div className="container mx-auto max-w-3xl px-4 py-8">
        <FormFiller form={form} />
      </div>
    </main>
  );
}
