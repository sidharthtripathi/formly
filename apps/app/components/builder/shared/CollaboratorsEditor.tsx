"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { authedFetch } from "@/lib/api-helpers";

type Role = "viewer" | "editor" | "admin";
type Collaborator = { id: string; email: string; name: string | null; role: Role };
type Change = { action: "add"; email: string; role: Role } |
  { action: "update"; userId: string; role: Role } | { action: "remove"; userId: string };

const roles = [
  { value: "viewer", label: "Viewer" },
  { value: "editor", label: "Editor" },
  { value: "admin", label: "Admin" },
];

export function CollaboratorsEditor({ formId }: { formId: string }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("editor");
  const queryClient = useQueryClient();
  const key = ["collaborators", formId];
  const endpoint = `/api/forms/${formId}/collaborators`;
  const list = useQuery({
    queryKey: key,
    queryFn: () => authedFetch<{ data: Collaborator[] }>(endpoint),
    enabled: open,
  });
  const change = useMutation({
    mutationFn: (input: Change) => authedFetch<{ data: Collaborator[] }>(endpoint, {
      method: "POST", body: JSON.stringify(input),
    }),
    onSuccess: (data, input) => {
      queryClient.setQueryData(key, data);
      if (input.action === "add") setEmail("");
    },
  });

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <UserPlus className="h-4 w-4" /> Collaborators
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Collaborators</DialogTitle>
            <DialogDescription>Add existing Formly accounts. Viewers can read responses, editors can edit the draft, and admins can also manage publication.</DialogDescription>
          </DialogHeader>
          <form className="space-y-2" onSubmit={(event) => {
            event.preventDefault();
            change.mutate({ action: "add", email: email.trim(), role });
          }}>
            <Label htmlFor="collaborator-email">Collaborator email</Label>
            <div className="flex flex-wrap gap-2">
              <Input id="collaborator-email" type="email" className="flex-1" required
                value={email} onChange={(event) => setEmail(event.target.value)} />
              <select className="rounded border bg-background px-2" aria-label="New collaborator role"
                value={role} onChange={(event) => setRole(event.target.value as Role)}>
                {roles.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
              <Button type="submit" disabled={change.isPending}>Add</Button>
            </div>
          </form>
          {list.isLoading && <p role="status">Loading collaborators…</p>}
          {(change.error ?? list.error) && <p role="alert" className="text-sm text-destructive">{(change.error ?? list.error)?.message}</p>}
          {list.data?.data.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center gap-2 rounded border p-2">
              <span className="flex-1 truncate text-sm">{item.name || item.email}</span>
              <select className="rounded border bg-background px-2" aria-label={`Role for ${item.email}`} value={item.role}
                disabled={change.isPending} onChange={(event) =>
                  change.mutate({ action: "update", userId: item.id, role: event.target.value as Role })
                }>
                {roles.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${item.email}`} disabled={change.isPending}
                onClick={() => change.mutate({ action: "remove", userId: item.id })}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </DialogContent>
      </Dialog>
    </>
  );
}
