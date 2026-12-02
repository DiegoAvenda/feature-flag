import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { requireOrgAccess } from "@/server/dal/authz";
import { ConsoleShell } from "@/shared/components/console-shell";
import { environmentSchema } from "@/shared/schemas/common";

type WorkspaceLayoutProps = {
  children: React.ReactNode;
  params: Promise<{ orgSlug: string; env: string }>;
};

async function AuthenticatedWorkspace({ children, params }: WorkspaceLayoutProps) {
  const { orgSlug, env: rawEnv } = await params;
  const parsedEnv = environmentSchema.safeParse(rawEnv);
  if (!parsedEnv.success) {
    notFound();
  }

  const access = await requireOrgAccess({
    orgSlug,
    minimumRole: "viewer",
  });

  if (!access.ok) {
    if (access.error.code === "UNAUTHENTICATED") {
      redirect(`/login?redirect=/${orgSlug}/${parsedEnv.data}/flags`);
    }

    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-black px-4 text-center text-zinc-50">
        <div className="max-w-md space-y-3 rounded-xl border border-zinc-800 bg-zinc-950 p-6">
          <h1 className="text-lg font-semibold text-white">Access Restricted</h1>
          <p className="text-sm text-zinc-400">{access.error.message}</p>
          <Link
            href="/login"
            className="inline-flex rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
          >
            Return to Sign In
          </Link>
        </div>
      </main>
    );
  }

  return (
    <ConsoleShell
      orgSlug={access.data.orgSlug}
      orgName={access.data.orgName}
      env={parsedEnv.data}
      role={access.data.role}
      userEmail={access.data.userEmail}
    >
      {children}
    </ConsoleShell>
  );
}

export default function WorkspaceLayout({ children, params }: WorkspaceLayoutProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-black text-sm text-zinc-400">
          Loading FlagForge console...
        </div>
      }
    >
      <AuthenticatedWorkspace params={params}>{children}</AuthenticatedWorkspace>
    </Suspense>
  );
}
