"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { usePublishForm, useUpdateForm } from "@/hooks/useForms";
import type { FormSchema } from "@formly/shared/types/form-schema";
import type { Form, FormAccessMode } from "@formly/shared/types/api";
import { isFieldIncomplete, slugify } from "@formly/shared/utils";
import { motion } from "framer-motion";
import { Copy, RefreshCw, Check, Globe, Lock, MailCheck } from "lucide-react";

interface PublishModalProps {
  form: Form;
  schema: FormSchema;
  onPublished: (form: Form) => void;
  open: boolean;
  onClose: () => void;
  onFixQuestions: (id: string) => void;
}

export function PublishModal({ form, schema, open, onClose, onPublished, onFixQuestions }: PublishModalProps) {
  const publishForm = usePublishForm();
  const updateForm = useUpdateForm();
  const [opensAt, setOpensAt] = useState(() => localDateTime(schema.settings.opensAt));
  const [closesAt, setClosesAt] = useState(() => localDateTime(schema.settings.closesAt));
  const [status, setStatus] = useState(form.status);
  const [accessMode, setAccessMode] = useState<FormAccessMode>(form.accessMode ?? "ANONYMOUS");
  const [allowMultiple, setAllowMultiple] = useState(schema.settings.allowMultipleSubmissions);
  const [slug, setSlug] = useState(form.publicSlug ?? "");
  const [publishedSlug, setPublishedSlug] = useState(form.publicSlug ?? "");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [showQuestionWarning, setShowQuestionWarning] = useState(false);
  const incompleteFields = schema.fields.filter(isFieldIncomplete);

  const appUrl = typeof window === "undefined" ? "" : window.location.origin;
  const publicUrl = publishedSlug ? `${appUrl}/f/${publishedSlug}` : "";

  const handlePublish = async (acknowledgeIncompleteFields = false) => {
    setError("");
    try {
      const settings = {
        ...schema.settings,
        opensAt: opensAt ? new Date(opensAt).toISOString() : undefined,
        closesAt: closesAt ? new Date(closesAt).toISOString() : undefined,
      };
      if (settings.opensAt && settings.closesAt && settings.opensAt >= settings.closesAt) {
        setError("The closing time must be after the opening time.");
        return;
      }
      if (incompleteFields.length > 0 && !acknowledgeIncompleteFields) {
        setShowQuestionWarning(true);
        return;
      }
      const published = await publishForm.mutateAsync({
        formId: form.id, schema: { ...schema, settings }, slug: slug.trim() || undefined, accessMode, allowMultiple,
        acknowledgeIncompleteFields,
      });
      setShowQuestionWarning(false);
      setPublishedSlug(published.publicSlug ?? "");
      setStatus(published.status);
      setSlug(published.publicSlug ?? "");
      onPublished(published);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not publish form.");
    }
  };

  const closeForm = async () => {
    try {
      const closed = await updateForm.mutateAsync({ formId: form.id, schema, status: "closed" });
      setStatus(closed.status);
      onPublished(closed);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not close this form.");
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
    } catch {
      setError("Could not copy the link. Open it to copy the address.");
    }
  };

  const handleRegenerateSlug = () => {
    const base = slugify(schema.title).slice(0, 75).replace(/-$/, "") || "form";
    setSlug(`${base}-${crypto.randomUUID().slice(0, 8)}`);
  };

  if (showQuestionWarning && incompleteFields.length > 0) {
    return (
      <Dialog open={open} onOpenChange={onClose}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Some questions will be hidden</DialogTitle>
            <DialogDescription>These questions will be hidden from respondents if you publish now.</DialogDescription>
          </DialogHeader>
          <ul className="max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-sm">
            {incompleteFields.map((field) => (
              <li key={field.id} className="break-words">
                {field.label.trim() || "Untitled question"}
                <span className="text-muted-foreground"> · {field.label.trim() ? "No options" : "Missing title"}</span>
              </li>
            ))}
          </ul>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => void handlePublish(true)} disabled={publishForm.isPending}>
              {publishForm.isPending ? "Publishing…" : "Publish anyway"}
            </Button>
            <Button autoFocus onClick={() => onFixQuestions(incompleteFields[0].id)} disabled={publishForm.isPending}>
              Fix questions
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Globe className="w-4 h-4" />
            Publish Form
          </DialogTitle>
          <DialogDescription>Choose who can respond and when the link is open.</DialogDescription>
        </DialogHeader>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-6 py-4"
        >
          {/* Access Control */}
          <div className="space-y-3">
            <Label>Who can fill this form?</Label>
            <div className="space-y-2">
              <motion.label
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                  accessMode === "ANONYMOUS" ? "bg-primary/5 border-primary" : ""
                }`}
              >
                <input
                  type="radio"
                  name="respondent-access"
                  checked={accessMode === "ANONYMOUS"}
                  onChange={() => setAccessMode("ANONYMOUS")}
                  className="mt-0.5"
                />
                <div>
                  <span className="font-medium text-sm flex items-center gap-2">
                    <Globe className="w-3 h-3" />
                    Anyone with the link (Anonymous)
                  </span>
                  <p className="text-xs text-muted-foreground">Immediate access, no login or verification required</p>
                </div>
              </motion.label>
              <motion.label
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                  accessMode === "EMAIL_OTP" ? "bg-primary/5 border-primary" : ""
                }`}
              >
                <input
                  type="radio"
                  name="respondent-access"
                  checked={accessMode === "EMAIL_OTP"}
                  onChange={() => setAccessMode("EMAIL_OTP")}
                  className="mt-0.5"
                />
                <div>
                  <span className="font-medium text-sm flex items-center gap-2">
                    <MailCheck className="w-3 h-3" />
                    Verify email address (Email OTP)
                  </span>
                  <p className="text-xs text-muted-foreground">Respondents verify a 6-digit email code without needing an account</p>
                </div>
              </motion.label>
              <motion.label
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                  accessMode === "AUTHENTICATED" ? "bg-primary/5 border-primary" : ""
                }`}
              >
                <input
                  type="radio"
                  name="respondent-access"
                  checked={accessMode === "AUTHENTICATED"}
                  onChange={() => setAccessMode("AUTHENTICATED")}
                  className="mt-0.5"
                />
                <div>
                  <span className="font-medium text-sm flex items-center gap-2">
                    <Lock className="w-3 h-3" />
                    Signed-in users only
                  </span>
                  <p className="text-xs text-muted-foreground">Respondents must sign in to Formly</p>
                </div>
              </motion.label>
            </div>
          </div>

          {/* Allow Multiple Submissions */}
          <div className="flex items-center justify-between">
            <Label htmlFor="allow-multiple" className="cursor-pointer">
              Allow multiple submissions from the same person
            </Label>
            <Switch
              id="allow-multiple"
              checked={allowMultiple}
              onCheckedChange={(checked) => setAllowMultiple(checked)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="form-opens">Opens (optional)</Label>
              <Input id="form-opens" type="datetime-local" value={opensAt} onChange={(event) => setOpensAt(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="form-closes">Closes (optional)</Label>
              <Input id="form-closes" type="datetime-local" value={closesAt} onChange={(event) => setClosesAt(event.target.value)} />
            </div>
          </div>

          {/* Public URL */}
          <div className="space-y-2">
            <Label htmlFor="slug">Public URL</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  /f/
                </span>
                <Input
                  id="slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="your-form-slug"
                  className="flex-1 pl-10"
                />
              </div>
              <Button variant="outline" size="icon" aria-label="Regenerate public link" onClick={handleRegenerateSlug}>
                <RefreshCw className="w-4 h-4" />
              </Button>
              <Button variant="outline" size="icon" aria-label={copied ? "Link copied" : "Copy public link"} onClick={handleCopy} disabled={!publicUrl}>
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </Button>
            </div>
            {publicUrl && (
              <a className="text-sm underline" href={publicUrl} target="_blank" rel="noreferrer">Open published form</a>
            )}
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </motion.div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {status === "published" && (
            <Button variant="outline" onClick={closeForm} disabled={updateForm.isPending || publishForm.isPending}>Stop accepting responses</Button>
          )}
          <Button onClick={() => void handlePublish()} disabled={publishForm.isPending || updateForm.isPending}>
            {publishForm.isPending ? "Publishing..." : publishedSlug ? "Update publication" : "Publish"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function localDateTime(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
