"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/lib/auth";

export async function signInWithPassword(email: string, password: string) {
  if (typeof email !== "string" || typeof password !== "string" || email.length > 254 || password.length > 72) {
    return false;
  }
  try {
    await signIn("credentials", {
      email: email.trim().toLowerCase(), password, redirect: false, redirectTo: "/",
    });
    return true;
  } catch (error) {
    if (error instanceof AuthError && error.type === "CredentialsSignin") return false;
    throw error;
  }
}
