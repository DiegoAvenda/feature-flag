"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";

export type DemoPersona = "owner" | "viewer";

export type DemoLoginResult = { ok: true; redirectTo: string } | { ok: false; error: string };

function getDemoCredentials(persona: DemoPersona): { email: string; password: string } {
  if (persona === "owner") {
    return {
      email: process.env.DEMO_OWNER_EMAIL ?? "owner@acme.dev",
      password: process.env.DEMO_OWNER_PASSWORD ?? "demo-owner-password-2026",
    };
  }
  return {
    email: process.env.DEMO_VIEWER_EMAIL ?? "viewer@acme.dev",
    password: process.env.DEMO_VIEWER_PASSWORD ?? "demo-viewer-password-2026",
  };
}

export async function signInDemoAction(persona: DemoPersona): Promise<DemoLoginResult> {
  if (process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "false") {
    return { ok: false, error: "Demo login is disabled in this environment." };
  }

  const credentials = getDemoCredentials(persona);
  const requestHeaders = await headers();

  try {
    await auth.api.signInEmail({
      body: {
        email: credentials.email,
        password: credentials.password,
      },
      headers: requestHeaders,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to sign in. Ensure MONGODB_URI is configured and run pnpm db:seed.";
    return {
      ok: false,
      error: `${message} (Verify MONGODB_URI is reachable and pnpm db:seed has been executed.)`,
    };
  }

  redirect("/acme-corp/production/flags");
}
