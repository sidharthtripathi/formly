"use client";

import { useRouter } from "next/navigation";
import { PageRenderer } from "./PageRenderer";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { motion } from "framer-motion";
import type { FormSchema } from "@formly/shared/types/form-schema";

interface FormFillerProps {
  form: {
    id: string;
    title: string;
    description?: string | null;
    schema: FormSchema;
    status: string;
  };
}

export function FormFiller({ form }: FormFillerProps) {
  const router = useRouter();

  if (form.status !== "published") {
    return (
      <div className="text-center py-12 space-y-4">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.3, type: "spring" }}
        >
          <Card className="max-w-sm mx-auto">
            <CardContent className="pt-6">
              <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h2 className="text-xl font-semibold mb-2">{form.status === "scheduled" ? "Form Opens Soon" : "Form Closed"}</h2>
              <p className="text-muted-foreground mb-4">{form.status === "scheduled" ? "This form is not accepting responses yet." : "This form is no longer accepting responses."}</p>
              <Button variant="outline" onClick={() => router.push("/")}>
                Go Home
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="max-w-2xl mx-auto"
    >
      <div className="mb-8">
        <h1 className="text-2xl font-bold mb-2">{form.title}</h1>
        {form.description && (
          <p className="text-muted-foreground">{form.description}</p>
        )}
      </div>

      <PageRenderer
        schema={form.schema}
        formId={form.id}
      />
    </motion.div>
  );
}
