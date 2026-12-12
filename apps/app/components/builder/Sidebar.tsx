"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import Link from "next/link";
import { useForms } from "@/hooks/useForms";
import { useUser } from "@/hooks/useUser";
import { useDeleteForm } from "@/hooks/useForms";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  MoreHorizontal,
  Pencil,
  Eye,
  Copy,
  Save,
  Trash2,
  FileText,
  CheckCircle,
  Circle,
  Clock,
  X,
  Sparkles,
  LayoutDashboard,
  Store,
  LogOut,
  User as UserIcon,
  PanelLeft,
} from "lucide-react";
import { signOut } from "next-auth/react";

type FormListItem = {
  id: string;
  title: string;
  status: string;
  isPublished: boolean;
  publicSlug?: string | null;
};

export function Sidebar() {
  const { data: forms, isLoading } = useForms() as { data: FormListItem[] | undefined; isLoading: boolean };
  const { data: user } = useUser();
  const deleteForm = useDeleteForm();
  const [isOpen, setIsOpen] = useState(false);

  const publishedForms = forms?.filter((form) => form.status !== "draft") ?? [];
  const draftForms = forms?.filter((form) => form.status === "draft") ?? [];

  return (
    <>
      {/* Floating Toggle (visible when sidebar is closed) */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed top-3 left-4 z-[40] p-2 hover:bg-muted rounded-md transition-colors text-muted-foreground"
          title="Expand Sidebar"
        >
          <PanelLeft className="w-5 h-5" />
        </button>
      )}

      <AnimatePresence>
        <motion.aside
          inert={!isOpen}
          initial={false}
          animate={{
            x: isOpen ? 0 : "-100%",
          }}
          transition={{ duration: 0.3, ease: "easeInOut" }}
          className="fixed inset-y-0 left-0 z-50 bg-background border-r overflow-hidden shadow-2xl w-[280px]"
        >
          <div className="flex flex-col h-full w-[280px]">
            {/* Header */}
            <div className="p-4 border-b flex items-center justify-between">
              <Link
                href="/"
                className="flex items-center gap-2 font-bold text-lg hover:text-primary transition-colors"
              >
                <Sparkles className="w-5 h-5 text-primary" />
                <span>formly</span>
              </Link>
              <button 
                onClick={() => setIsOpen(false)} 
                className="p-2 hover:bg-muted rounded-md transition-colors text-muted-foreground" 
                title="Collapse Sidebar"
              >
                <PanelLeft className="w-5 h-5" />
              </button>
            </div>

            {/* New Form Button */}
            <div className="p-3">
                <Button asChild className="w-full" size="sm">
                  <Link href="/builder/new">
                    <Plus className="w-4 h-4 mr-2" />
                    New Form
                  </Link>
                </Button>
              </div>

            {/* Forms List */}
            <div className="flex-1 overflow-auto space-y-2 p-2">
              <SidebarFormSection
                title="My Forms"
                icon={<LayoutDashboard className="w-3 h-3" />}
                forms={publishedForms}
                isLoading={isLoading}
                emptyLabel="No published forms yet"
                onDelete={(id) => deleteForm.mutate(id)}
              />
              <SidebarFormSection
                title="Drafts"
                icon={<FileText className="w-3 h-3" />}
                forms={draftForms}
                isLoading={isLoading}
                emptyLabel="No drafts yet"
                emptyAction={
                  forms?.length === 0 ? (
                    <Link
                      href="/builder/new"
                      className="text-primary hover:underline mt-2 inline-block"
                    >
                      Create your first form
                    </Link>
                  ) : undefined
                }
                onDelete={(id) => deleteForm.mutate(id)}
              />
            </div>

            {/* User Section */}
            <div className="border-t p-4">
              {user ? (
                <div className="flex items-center gap-3">
                    <div className="flex-shrink-0">
                      {user.avatarUrl ? (
                        <img
                          src={user.avatarUrl}
                          alt={user.name || "User"}
                          className="w-9 h-9 rounded-full"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center">
                          <UserIcon className="w-5 h-5 text-primary" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {user.name || "User"}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {user.email}
                      </p>
                    </div>
                    <button
                      onClick={() => signOut({ callbackUrl: "/login" })}
                      className="p-2 rounded-md hover:bg-muted transition-colors"
                      title="Sign out"
                    >
                      <LogOut className="w-4 h-4 text-muted-foreground" />
                    </button>
                  </div>
              ) : (
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-muted animate-pulse" />
                    <div className="flex-1 space-y-1">
                      <div className="h-3 w-20 bg-muted rounded animate-pulse" />
                    </div>
                  </div>
              )}

              <div className="mt-3 space-y-1">
                <Link
                  href="/templates"
                  className="flex items-center gap-2 px-3 py-2 rounded-md text-sm hover:bg-muted transition-colors"
                >
                  <Save className="w-4 h-4" />
                  My Templates
                </Link>
                <Link
                  href="/marketplace"
                  className="flex items-center gap-2 px-3 py-2 rounded-md text-sm hover:bg-muted transition-colors"
                >
                  <Store className="w-4 h-4" />
                  Marketplace
                </Link>
              </div>
            </div>
          </div>
        </motion.aside>
      </AnimatePresence>

      {/* Overlay (always covers beneath sidesheet on all screens) */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-40 backdrop-blur-sm"
            onClick={() => setIsOpen(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function SidebarFormSection({
  title,
  icon,
  forms,
  isLoading,
  emptyLabel,
  emptyAction,
  onDelete,
}: {
  title: string;
  icon: ReactNode;
  forms: FormListItem[];
  isLoading: boolean;
  emptyLabel: string;
  emptyAction?: ReactNode;
  onDelete: (id: string) => void;
}) {
  return (
    <div>
      <h3 className="px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-2">
        {icon}
        {title}
      </h3>

      {isLoading && (
        <div className="space-y-2 p-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-14 bg-muted rounded-lg animate-pulse" />
          ))}
        </div>
      )}

      {!isLoading && forms.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center py-4 text-muted-foreground text-sm"
        >
          <p>{emptyLabel}</p>
          {emptyAction}
        </motion.div>
      )}

      <motion.div className="space-y-1" initial={false}>
        {forms.map((form, index) => (
          <motion.div
            key={form.id}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.05 }}
          >
            <FormListItem
              form={form}
              onDelete={() => onDelete(form.id)}
            />
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}

function FormListItem({
  form,
  onDelete,
}: {
  form: {
    id: string;
    title: string;
    status: string;
    isPublished: boolean;
    publicSlug?: string | null;
  };
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);

  const statusBadge = () => {
    if (form.status === "published") {
      return (
        <span className="inline-flex items-center gap-1 text-xs text-primary">
          <CheckCircle className="w-3 h-3" />
          Published
        </span>
      );
    }
    if (form.status === "closed") {
      return (
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <Clock className="w-3 h-3" />
          Closed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <Circle className="w-3 h-3" />
        Draft
      </span>
    );
  };

  return (
    <motion.div
      whileHover={{ scale: 1.01 }}
      whileTap={{ scale: 0.99 }}
      className={cn(
        "group flex items-center justify-between p-2 rounded-md hover:bg-muted transition-colors cursor-pointer",
        open && "bg-muted"
      )}
    >
      <Link
        href={`/builder/${form.id}`}
        className="flex-1 min-w-0 py-1"
      >
        <div className="truncate text-sm font-medium">{form.title || "Untitled"}</div>
        <div className="flex items-center gap-2 mt-0.5">
          {statusBadge()}
        </div>
      </Link>

      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <button
            className="p-1 rounded hover:bg-accent opacity-0 group-hover:opacity-100 transition-opacity"
            onClick={(e) => e.preventDefault()}
          >
            <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem asChild>
            <Link href={`/builder/${form.id}`} className="flex items-center gap-2">
              <Pencil className="w-4 h-4" />
              Edit Form
            </Link>
          </DropdownMenuItem>
          {form.status !== "draft" && (
            <DropdownMenuItem asChild>
              <Link href={`/forms/${form.id}/responses`} className="flex items-center gap-2">
                <Eye className="w-4 h-4" />
                View Responses
              </Link>
            </DropdownMenuItem>
          )}

          {form.publicSlug && (
            <DropdownMenuItem
              onClick={() => {
                navigator.clipboard.writeText(`${window.location.origin}/f/${form.publicSlug}`);
              }}
              className="flex items-center gap-2"
            >
              <Copy className="w-4 h-4" />
              Copy Public URL
            </DropdownMenuItem>
          )}

          <DropdownMenuItem asChild>
            <Link href={`/templates?form=${form.id}`} className="flex items-center gap-2">
              <Save className="w-4 h-4" />
              Save as Template
            </Link>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={onDelete}
            className="flex items-center gap-2 text-destructive focus:text-destructive"
          >
            <Trash2 className="w-4 h-4" />
            Delete Form
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </motion.div>
  );
}
