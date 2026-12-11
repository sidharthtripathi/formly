"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useForms } from "@/hooks/useForms";
import { useUser } from "@/hooks/useUser";
import { ArrowLeft, ArrowRight, BarChart, Briefcase, Bug, Calendar, Clock, FilePlus, FileText, LayoutTemplate, MessageSquare, Plus, Sparkles, Target } from "lucide-react";

const QUICK_TEMPLATES = [
  { name: "Contact Form", icon: MessageSquare, slug: "contact" },
  { name: "Customer Feedback", icon: BarChart, slug: "feedback" },
  { name: "Event Registration", icon: Calendar, slug: "event" },
  { name: "Job Application", icon: Briefcase, slug: "job-app" },
  { name: "Customer Survey", icon: Target, slug: "survey" },
  { name: "Lead Generation", icon: Sparkles, slug: "lead-gen" },
  { name: "Bug Report", icon: Bug, slug: "bug-report" },
  { name: "Meeting Booking", icon: Clock, slug: "booking" },
];

export default function DashboardHomePage() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"choose" | "templates" | "ai">("choose");
  const [prompt, setPrompt] = useState("");
  const { data: forms, isLoading, isError, refetch } = useForms();
  const { data: user } = useUser();
  const router = useRouter();
  const canGenerate = user?.plan === "PRO";

  const startDraft = (template?: string) => {
    setOpen(false);
    router.push(template ? `/builder/new?template=${template}` : "/builder/new");
  };

  const handleGenerate = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canGenerate || !prompt.trim()) return;
    sessionStorage.setItem("newFormPrompt", prompt.trim());
    startDraft();
  };

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-5 pb-16 pt-20 sm:px-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b pb-6">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">My forms</h1>
        <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (next) setStep("choose"); }}>
          <DialogTrigger asChild>
            <Button size="lg" className="h-10 bg-indigo-700 px-4 text-white hover:bg-indigo-800 dark:bg-indigo-400 dark:text-indigo-950 dark:hover:bg-indigo-300">
              <Plus /> New form
            </Button>
          </DialogTrigger>
          <DialogContent aria-describedby={undefined} className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 sm:max-w-lg">
            <DialogHeader className="pr-8">
              <DialogTitle className="text-lg">{step === "choose" ? "New form" : step === "templates" ? "Choose a template" : "Generate with AI"}</DialogTitle>
            </DialogHeader>

            {step !== "choose" && (
              <Button variant="ghost" className="justify-self-start" onClick={() => setStep("choose")}><ArrowLeft /> Back</Button>
            )}

            {step === "choose" && (
              <div className="grid gap-2">
                <Button variant="outline" className="h-12 justify-between px-3" onClick={() => startDraft()}>
                  <span className="flex items-center gap-3"><FilePlus /> Blank form</span><ArrowRight />
                </Button>
                <Button variant="outline" className="h-12 justify-between px-3" onClick={() => setStep("templates")}>
                  <span className="flex items-center gap-3"><LayoutTemplate /> Use a template</span><ArrowRight />
                </Button>
                <Button variant="outline" className="h-12 justify-between px-3" onClick={() => setStep("ai")}>
                  <span className="flex items-center gap-3"><Sparkles /> Generate with AI</span>
                  {!canGenerate && <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">Pro</span>}
                </Button>
              </div>
            )}

            {step === "templates" && (
              <div className="grid gap-1 sm:grid-cols-2">
                {QUICK_TEMPLATES.map(({ slug, name, icon: Icon }) => (
                  <Button key={slug} variant="ghost" className="h-11 justify-start" onClick={() => startDraft(slug)}>
                    <Icon /> {name}
                  </Button>
                ))}
              </div>
            )}

            {step === "ai" && (canGenerate ? (
              <form onSubmit={handleGenerate} className="grid gap-3">
                <label htmlFor="form-prompt" className="font-medium">Describe your form</label>
                <Textarea id="form-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)}
                  placeholder="An event registration form with attendee details and dietary preferences" className="min-h-28" />
                <Button type="submit" className="justify-self-end" disabled={!prompt.trim()}><Sparkles /> Generate form</Button>
              </form>
            ) : <p className="text-sm text-muted-foreground">{user ? "AI generation requires Formly Pro." : "Plan details are currently unavailable. You can still start with a blank form or template."}</p>)}
          </DialogContent>
        </Dialog>
      </header>

      <section aria-labelledby="recent-forms" className="mt-8">
        <h2 id="recent-forms" className="mb-4 text-xl font-semibold tracking-tight">Recent forms</h2>
        <div className="overflow-hidden rounded-xl border bg-card">
          {isLoading && <p role="status" className="px-5 py-8 text-sm text-muted-foreground">Loading forms…</p>}
          {isError && <div role="alert" className="px-5 py-8 text-sm">Couldn’t load forms. <Button variant="link" onClick={() => refetch()}>Try again</Button></div>}
          {forms?.length === 0 && (
            <div className="flex flex-col items-start gap-2 px-5 py-9 sm:px-8">
              <FileText aria-hidden className="mb-1 size-5 text-indigo-700 dark:text-indigo-300" />
              <h3 className="font-medium">No forms yet</h3>
              <p className="text-sm text-muted-foreground">Start with a blank form or choose a template below.</p>
            </div>
          )}
          {!!forms?.length && (
            <ul className="divide-y divide-border">
              {forms.slice(0, 8).map((form) => (
                <li key={form.id}>
                  <Link href={form.role === "viewer" ? `/forms/${form.id}/responses` : `/builder/${form.id}`}
                    className="flex min-w-0 items-center gap-3 px-4 py-3.5 text-sm hover:bg-muted/50 focus-visible:bg-muted focus-visible:outline-none sm:px-5">
                    <FileText aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate font-medium">{form.title}</span>
                    <span className={form.status === "published" ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}>
                      {form.status === "published" ? "Published" : form.status === "closed" ? "Closed" : "Draft"}
                    </span>
                    <ArrowRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-labelledby="templates" className="mt-10">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="templates" className="text-xl font-semibold tracking-tight">Templates</h2>
          <Button asChild variant="ghost"><Link href="/templates">Browse templates <ArrowRight /></Link></Button>
        </div>
        <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 lg:grid-cols-4">
          {QUICK_TEMPLATES.slice(0, 4).map(({ name, icon: Icon, slug }) => (
            <Link href={`/builder/new?template=${slug}`} key={slug}
              className="group flex flex-col gap-4 rounded-xl border bg-card p-4 hover:border-indigo-300 hover:bg-indigo-50/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/30">
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-indigo-50 p-2 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"><Icon className="size-4" /></span>
                <ArrowRight className="size-4 text-muted-foreground group-hover:text-foreground" />
              </div>
              <span className="text-sm font-medium">{name}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
