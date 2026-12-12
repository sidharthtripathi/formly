export type { FieldType } from './form-schema';

export type Plan = 'FREE' | 'PRO';
export type FormAccessMode = 'ANONYMOUS' | 'EMAIL_OTP' | 'AUTHENTICATED';
export type FormStatus = 'draft' | 'published' | 'closed';
export type SubscriptionStatus = 'active' | 'canceled' | 'past_due';

export interface ApiResponse<T> {
  data?: T;
  error?: string;
  success?: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  page: number;
  limit: number;
  total?: number;
}

export interface User {
  id: string;
  googleId: string;
  email: string;
  name?: string;
  avatarUrl?: string;
  plan: Plan;
  hasActiveSubscription?: boolean;
  aiActionsThisMonth?: number;
  monthlyAiSoftCap?: number;
  aiUsageResetAt?: string;
  isAiUsageExhausted?: boolean;
  aiCreditsUsed: number;
  aiCreditsResetAt: string;
}

export interface Form {
  id: string;
  ownerId: string;
  workspaceId?: string;
  role?: "owner" | "admin" | "editor" | "viewer";
  title: string;
  description?: string;
  schema: import('./form-schema').FormSchema;
  domainProfile?: {
    domain: string;
    entityLabel: string;
    suggestedPrompts: string[];
  } | null;
  isPublished: boolean;
  accessMode: FormAccessMode;
  publicSlug?: string;
  status: FormStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FormResponse {
  id: string;
  formId: string;
  respondentId?: string;
  verifiedEmail?: string;
  answers: Record<string, unknown>;
  attachments?: Array<{ id: string; fieldId: string; fileName: string }>;
  metadata?: {
    userAgent?: string;
    ip?: string;
    submittedAt?: string;
  };
  submittedAt: string;
}

export interface CreditStatus {
  used: number;
  limit: number;
  resetsAt: string;
}
