"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { BuilderShell } from "@/components/builder/BuilderShell";
import { Button } from "@/components/ui/button";
import { useFormStore } from "@/stores/formStore";
import { useCreateForm, useForm } from "@/hooks/useForms";
import { useFormGeneration } from "@/hooks/useAI";
import type { FormSchema } from "@formly/shared/types/form-schema";
import type { Form } from "@formly/shared/types/api";

function starterSchema(template: string | null): FormSchema {
  const starters: Record<string, [string, Array<[string, FormSchema["fields"][number]["type"]]>]> = {
    contact: ["Contact Form", [["Name", "short_text"], ["Email", "email"], ["Message", "long_text"]]],
    feedback: ["Customer Feedback", [["Overall rating", "rating"], ["Feedback", "long_text"]]],
    event: ["Event Registration", [["Attendee name", "short_text"], ["Email", "email"], ["Dietary needs", "long_text"]]],
    "job-app": ["Job Application", [["Name", "short_text"], ["Email", "email"], ["Portfolio or résumé link", "url"], ["Cover letter", "long_text"]]],
    survey: ["Customer Survey", [["How satisfied are you?", "rating"], ["What could we improve?", "long_text"]]],
    "lead-gen": ["Lead Generation", [["Name", "short_text"], ["Work email", "email"], ["Company", "short_text"]]],
    "bug-report": ["Bug Report", [["Summary", "short_text"], ["Steps to reproduce", "long_text"]]],
    booking: ["Meeting Booking", [["Name", "short_text"], ["Email", "email"], ["Preferred time", "date_time"]]],
  };
  const [title, fields] = template && Object.hasOwn(starters, template) ? starters[template] : ["Untitled Form", []];
  return {
    id: crypto.randomUUID(), title, version: 1,
    pages: [{ id: crypto.randomUUID(), index: 0, title: "Page 1" }],
    fields: fields.map(([label, type], order) => ({
      id: crypto.randomUUID(), label, type, order, pageIndex: 0, required: order === 0,
    })),
    settings: { showProgressBar: true, allowMultipleSubmissions: false, successMessage: "Thank you for your response!" },
  };
}

function CreateDraft({ template }: { template: string | null }) {
  const router = useRouter();
  const { mutateAsync } = useCreateForm();
  const started = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const schema = starterSchema(template);
    const prompt = sessionStorage.getItem("newFormPrompt");
    void mutateAsync({ title: schema.title, schema }).then((form) => {
      sessionStorage.removeItem("newFormPrompt");
      if (prompt) sessionStorage.setItem(`prompt:${form.id}`, prompt);
      router.replace(`/builder/${form.id}`);
    }).catch((error: unknown) => {
      setError(error instanceof Error ? error.message : "Failed to create form.");
    });
  }, [mutateAsync, router, template]);

  return error
    ? <p role="alert" className="p-8">{error} <Link className="underline" href="/">Return to dashboard</Link></p>
    : <p className="p-8" role="status">Creating draft…</p>;
}

function LoadedBuilder({ form }: { form: Form }) {
  const [initialSchema] = useState(() => ({
    ...form.schema,
    id: form.schema.id ?? form.id,
    description: form.schema.description ?? form.description ?? undefined,
    pages: form.schema.pages?.length ? form.schema.pages : [{ id: "page-1", index: 0, title: "Page 1" }],
    fields: (form.schema.fields ?? []).map((field, index) => ({
      ...field, pageIndex: field.pageIndex ?? 0, order: field.order ?? index,
    })),
    settings: {
      ...form.schema.settings,
      showProgressBar: form.schema.settings?.showProgressBar ?? true,
      allowMultipleSubmissions: form.schema.settings?.allowMultipleSubmissions ?? true,
      successMessage: form.schema.settings?.successMessage ?? "Thank you for your response!",
    },
  }));
  const loadSchema = useFormStore((state) => state.loadSchema);
  const [ready, setReady] = useState(false);
  const [prompt, setPrompt] = useState<string | null>(null);
  const { generate, stop, isGenerating, error } = useFormGeneration();
  const initialized = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (initialized.current) return;
      initialized.current = true;
      const promptKey = `prompt:${form.id}`;
      const initialPrompt = sessionStorage.getItem(promptKey);
      sessionStorage.removeItem(promptKey);
      loadSchema(initialSchema, initialPrompt ? "ai" : "manual");
      setReady(true);
      if (initialPrompt) {
        setPrompt(initialPrompt);
        void generate(initialPrompt);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [form.id, generate, initialSchema, loadSchema]);

  if (!ready) return <p className="p-8" role="status">Loading editor…</p>;
  return (
    <>
      {isGenerating && <Button onClick={stop} variant="outline" className="m-2">Stop generation</Button>}
      <BuilderShell form={form} initialSchema={initialSchema} initialMessage={prompt} isLocked={isGenerating} generationError={error} />
    </>
  );
}

function BuilderContent() {
  const { formId } = useParams<{ formId: string }>();
  const params = useSearchParams();
  const { data: form, isLoading, error } = useForm(formId);
  if (formId === "new") return <CreateDraft template={params.get("template")} />;
  if (isLoading) return <p className="p-8" role="status">Loading form…</p>;
  if (!form) return <p role="alert" className="p-8">{error?.message || "Form not found."} <Link className="underline" href="/">Return to dashboard</Link></p>;
  if (form.role === "viewer") return <p className="p-8"><Link className="underline" href={`/forms/${form.id}/responses`}>View form responses</Link></p>;
  return <LoadedBuilder key={form.id} form={form} />;
}

export default function BuilderPage() {
  return <Suspense fallback={<p className="p-8">Loading editor…</p>}><BuilderContent /></Suspense>;
}
