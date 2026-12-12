import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/builder/Sidebar";
import { currentUser } from "@/lib/http";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  if (!(await currentUser())) redirect("/login");

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main>
        {children}
      </main>
    </div>
  );
}
