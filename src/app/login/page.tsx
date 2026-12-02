import type { Metadata } from "next";
import { getOAuthProviderStatus } from "@/server/auth/auth";
import { LoginPanel } from "./login-panel";

export const metadata: Metadata = {
  title: "Sign In",
};

export default function LoginPage() {
  const oauthStatus = getOAuthProviderStatus();
  const demoEnabled = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN !== "false";

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-black px-4 py-12 text-zinc-50">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(59,130,246,0.16),transparent_55%)]"
      />
      <LoginPanel oauthStatus={oauthStatus} demoEnabled={demoEnabled} />
    </main>
  );
}
