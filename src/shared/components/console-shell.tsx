"use client";

import { Activity, Flag, LogOut, Shield, ShieldAlert, ShieldCheck, Terminal } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { authClient } from "@/server/auth/auth-client";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import type { Environment, OrgRole } from "@/shared/schemas/common";

type ConsoleShellProps = {
  orgSlug: string;
  orgName: string;
  env: Environment;
  role: OrgRole;
  userEmail: string;
  children: React.ReactNode;
};

export function ConsoleShell({
  orgSlug,
  orgName,
  env,
  role,
  userEmail,
  children,
}: ConsoleShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const isAuditActive = pathname.includes("/audit");
  const isFlagsActive = !isAuditActive;
  const activeSection = isAuditActive ? "audit" : "flags";

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await authClient.signOut();
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Failed to sign out.");
      setSigningOut(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-black text-zinc-50">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Link
              href={`/${orgSlug}/${env}/flags`}
              className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-white"
            >
              <span className="flex size-8 items-center justify-center rounded-lg border border-blue-500/40 bg-blue-500/15 text-blue-400">
                <Terminal className="size-4" aria-hidden="true" />
              </span>
              <span>FlagForge</span>
            </Link>

            <span aria-hidden="true" className="text-zinc-700">
              /
            </span>

            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-zinc-200">{orgName}</span>
              <Badge
                variant="outline"
                className="border-zinc-800 bg-black font-mono text-[11px] text-zinc-400"
              >
                {orgSlug}
              </Badge>
            </div>

            <nav
              aria-label="Environment switcher"
              className="flex items-center rounded-lg border border-zinc-800 bg-black p-0.5"
            >
              <Link
                href={`/${orgSlug}/production/${activeSection}`}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  env === "production"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                production
              </Link>
              <Link
                href={`/${orgSlug}/staging/${activeSection}`}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  env === "staging"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                staging
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <Badge
              variant="outline"
              className={
                role === "owner"
                  ? "border-blue-500/40 bg-blue-500/10 text-blue-300"
                  : role === "developer"
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                    : "border-zinc-700 bg-zinc-900 text-zinc-300"
              }
            >
              {role === "owner" ? (
                <ShieldCheck className="mr-1 size-3" aria-hidden="true" />
              ) : role === "developer" ? (
                <Shield className="mr-1 size-3" aria-hidden="true" />
              ) : (
                <ShieldAlert className="mr-1 size-3" aria-hidden="true" />
              )}
              <span className="font-mono text-[11px]">{role}</span>
            </Badge>

            <span className="hidden text-xs text-zinc-400 md:inline">{userEmail}</span>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={signingOut}
              onClick={handleSignOut}
              className="text-zinc-400 hover:bg-zinc-900 hover:text-white"
            >
              <LogOut className="mr-1.5 size-3.5" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </div>

        <div className="mx-auto flex max-w-7xl items-center gap-1 px-4 sm:px-6">
          <nav aria-label="Workspace sections" className="flex items-center gap-1">
            <Link
              href={`/${orgSlug}/${env}/flags`}
              className={`inline-flex items-center gap-2 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                isFlagsActive
                  ? "border-blue-500 text-white"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Flag className="size-3.5" aria-hidden="true" />
              Feature Flags
            </Link>
            <Link
              href={`/${orgSlug}/${env}/audit`}
              className={`inline-flex items-center gap-2 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                isAuditActive
                  ? "border-blue-500 text-white"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Activity className="size-3.5" aria-hidden="true" />
              Audit Log (SHA-256)
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
