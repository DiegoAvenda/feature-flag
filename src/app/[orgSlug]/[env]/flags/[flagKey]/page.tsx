import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getFlagForOrgEnv } from "@/server/dal/flags";
import { FlagEditorForm } from "@/shared/components/flag-editor-form";
import { Badge } from "@/shared/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/components/ui/card";
import { environmentSchema } from "@/shared/schemas/common";

type FlagFullPageProps = {
  params: Promise<{ orgSlug: string; env: string; flagKey: string }>;
};

export default async function FlagFullPage({ params }: FlagFullPageProps) {
  const { orgSlug, env: rawEnv, flagKey } = await params;
  const parsedEnv = environmentSchema.safeParse(rawEnv);
  if (!parsedEnv.success) {
    notFound();
  }

  const result = await getFlagForOrgEnv({
    orgSlug,
    env: parsedEnv.data,
    flagKey,
  });

  if (!result.ok) {
    if (result.error.code === "UNAUTHENTICATED") {
      redirect(`/login?redirect=/${orgSlug}/${parsedEnv.data}/flags/${flagKey}`);
    }
    notFound();
  }

  const { authz, flag } = result.data;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href={`/${authz.orgSlug}/${parsedEnv.data}/flags`}
          className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to {parsedEnv.data} flags
        </Link>
        <Badge className="border-blue-500/40 bg-blue-500/15 font-mono text-xs text-blue-300">
          Direct Page View
        </Badge>
      </div>

      <Card className="border-zinc-800 bg-zinc-950">
        <CardHeader className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-zinc-700 font-mono text-xs text-zinc-300">
              {parsedEnv.data}
            </Badge>
            <code className="font-mono text-xs text-blue-400">{flag.key}</code>
          </div>
          <CardTitle className="text-xl text-white">{flag.name}</CardTitle>
        </CardHeader>
        <CardContent>
          <FlagEditorForm
            orgSlug={authz.orgSlug}
            env={parsedEnv.data}
            role={authz.role}
            flag={flag}
          />
        </CardContent>
      </Card>
    </div>
  );
}
