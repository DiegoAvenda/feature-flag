"use client";

import {
  Eye,
  GitBranch,
  KeyRound,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { authClient } from "@/server/auth/auth-client";
import { type DemoPersona, signInDemoAction } from "@/server/auth/demo";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Separator } from "@/shared/components/ui/separator";

type LoginPanelProps = {
  oauthStatus: {
    google: boolean;
    github: boolean;
  };
  demoEnabled: boolean;
};

export function LoginPanel({ oauthStatus, demoEnabled }: LoginPanelProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isEmailLoading, setIsEmailLoading] = useState(false);
  const [oauthPending, setOauthPending] = useState<"google" | "github" | null>(null);
  const [demoPending, setDemoPending] = useState<DemoPersona | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleOAuthSignIn(provider: "google" | "github") {
    const isConfigured = provider === "google" ? oauthStatus.google : oauthStatus.github;
    if (!isConfigured) {
      toast.error(
        `${provider === "google" ? "Google" : "GitHub"} OAuth credentials are not configured in .env.local. Use the 1-Click Demo Sandbox below.`,
      );
      return;
    }

    setOauthPending(provider);
    void authClient.signIn
      .social({
        provider,
        callbackURL: "/acme-corp/production/flags",
      })
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : "OAuth sign-in failed.");
        setOauthPending(null);
      });
  }

  function handleDemoSignIn(persona: DemoPersona) {
    setDemoPending(persona);
    startTransition(async () => {
      const result = await signInDemoAction(persona);
      if (result && !result.ok) {
        toast.error(result.error);
        setDemoPending(null);
      }
    });
  }

  async function handleEmailSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) {
      toast.error("Enter both email and password.");
      return;
    }

    setIsEmailLoading(true);
    try {
      const result = await authClient.signIn.email({
        email: email.trim(),
        password,
        callbackURL: "/acme-corp/production/flags",
      });
      if (result.error) {
        toast.error(result.error.message ?? "Invalid credentials.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Sign-in request failed.");
    } finally {
      setIsEmailLoading(false);
    }
  }

  return (
    <div className="relative z-10 w-full max-w-md space-y-6">
      <div className="flex flex-col items-center space-y-2 text-center">
        <div className="flex size-11 items-center justify-center rounded-xl border border-blue-500/40 bg-blue-500/10 text-blue-400 shadow-[0_0_24px_rgba(59,130,246,0.25)]">
          <Terminal className="size-5" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">FlagForge Console</h1>
        <p className="text-sm text-zinc-400">
          Multi-tenant Feature Flags, Progressive Rollouts &amp; SHA-256 Audit Trail
        </p>
      </div>

      {demoEnabled ? (
        <Card className="border-blue-500/30 bg-zinc-950/90 shadow-[0_0_32px_rgba(59,130,246,0.12)]">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base text-white">Demo Sandbox (1-Click Login)</CardTitle>
              <Badge className="border-blue-500/40 bg-blue-500/15 text-blue-300">
                Acme Corp Tenant
              </Badge>
            </div>
            <CardDescription className="text-zinc-400">
              Test RBAC enforcement and live flag mutations immediately without OAuth setup.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2.5">
            <Button
              type="button"
              onClick={() => handleDemoSignIn("owner")}
              disabled={isPending}
              className="h-auto w-full justify-between border border-blue-500/50 bg-blue-600 px-4 py-3 text-left text-white hover:bg-blue-500"
            >
              <span className="flex items-center gap-2.5">
                {demoPending === "owner" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="size-4" aria-hidden="true" />
                )}
                <span>
                  <span className="block text-sm font-semibold">Login as Production Owner</span>
                  <span className="block text-xs text-blue-100/80">
                    Full access · Production kill-switches &amp; API keys
                  </span>
                </span>
              </span>
              <Badge
                variant="secondary"
                className="bg-blue-950/80 font-mono text-[11px] text-blue-100"
              >
                owner
              </Badge>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => handleDemoSignIn("viewer")}
              disabled={isPending}
              className="h-auto w-full justify-between border-zinc-800 bg-zinc-900/70 px-4 py-3 text-left text-zinc-100 hover:border-zinc-700 hover:bg-zinc-900"
            >
              <span className="flex items-center gap-2.5">
                {demoPending === "viewer" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Eye className="size-4 text-zinc-400" aria-hidden="true" />
                )}
                <span>
                  <span className="block text-sm font-semibold">Login as Read-Only Auditor</span>
                  <span className="block text-xs text-zinc-400">
                    Read-only · Tests DAL RBAC rejection &amp; audit logging
                  </span>
                </span>
              </span>
              <Badge
                variant="outline"
                className="border-zinc-700 font-mono text-[11px] text-zinc-300"
              >
                viewer
              </Badge>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <Card className="border-zinc-800 bg-zinc-950">
        <CardHeader className="pb-4">
          <CardTitle className="text-base text-white">SSO &amp; Credentials</CardTitle>
          <CardDescription className="text-zinc-400">
            Authenticate with Better Auth social providers or email credentials.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={oauthPending !== null}
              onClick={() => handleOAuthSignIn("google")}
              className="border-zinc-800 bg-black text-zinc-100 hover:bg-zinc-900"
            >
              {oauthPending === "google" ? (
                <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
              ) : (
                <KeyRound className="mr-2 size-4 text-blue-400" aria-hidden="true" />
              )}
              Google
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={oauthPending !== null}
              onClick={() => handleOAuthSignIn("github")}
              className="border-zinc-800 bg-black text-zinc-100 hover:bg-zinc-900"
            >
              {oauthPending === "github" ? (
                <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
              ) : (
                <GitBranch className="mr-2 size-4 text-zinc-300" aria-hidden="true" />
              )}
              GitHub
            </Button>
          </div>

          {!oauthStatus.google || !oauthStatus.github ? (
            <p className="flex items-center gap-1.5 text-xs text-zinc-500">
              <ShieldAlert className="size-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
              <span>
                Add <code className="font-mono text-zinc-300">GOOGLE_CLIENT_*</code> /{" "}
                <code className="font-mono text-zinc-300">GITHUB_CLIENT_*</code> to enable live
                OAuth.
              </span>
            </p>
          ) : null}

          <div className="relative flex items-center py-1">
            <Separator className="bg-zinc-800" />
            <span className="mx-3 shrink-0 text-[11px] uppercase tracking-wider text-zinc-500">
              or email
            </span>
            <Separator className="bg-zinc-800" />
          </div>

          <form onSubmit={handleEmailSignIn} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="login-email" className="text-zinc-200">
                Work Email
              </Label>
              <Input
                id="login-email"
                name="email"
                type="email"
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                placeholder="owner@acme.dev"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="border-zinc-800 bg-black text-white placeholder:text-zinc-600"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password" className="text-zinc-200">
                Password
              </Label>
              <Input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                placeholder="••••••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="border-zinc-800 bg-black text-white placeholder:text-zinc-600"
              />
            </div>

            <Button
              type="submit"
              disabled={isEmailLoading}
              className="w-full bg-zinc-100 text-zinc-950 hover:bg-white"
            >
              {isEmailLoading ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                  Signing in...
                </>
              ) : (
                "Sign in with Email"
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
