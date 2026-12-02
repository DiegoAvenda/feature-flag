import { notFound, redirect } from "next/navigation";
import { getApiKeyPreviewForOrgEnv, listFlagsForOrgEnv } from "@/server/dal/flags";
import { EvaluationPlayground } from "@/shared/components/evaluation-playground";
import { environmentSchema } from "@/shared/schemas/common";
import { FlagsWorkspace } from "./flags-workspace";

type FlagsPageProps = {
  params: Promise<{ orgSlug: string; env: string }>;
};

export default async function FlagsPage({ params }: FlagsPageProps) {
  const { orgSlug, env: rawEnv } = await params;
  const parsedEnv = environmentSchema.safeParse(rawEnv);
  if (!parsedEnv.success) {
    notFound();
  }

  const result = await listFlagsForOrgEnv({
    orgSlug,
    env: parsedEnv.data,
  });

  if (!result.ok) {
    if (result.error.code === "UNAUTHENTICATED") {
      redirect(`/login?redirect=/${orgSlug}/${parsedEnv.data}/flags`);
    }
    notFound();
  }

  const apiKeyDoc = await getApiKeyPreviewForOrgEnv({
    orgId: result.data.authz.orgId,
    env: parsedEnv.data,
  });

  const flagsSignature = result.data.flags
    .map(
      (flag) => `${flag.key}:${String(flag.enabled)}:${flag.rolloutPercentage}:${flag.updatedAt}`,
    )
    .join("|");

  return (
    <FlagsWorkspace
      orgSlug={result.data.authz.orgSlug}
      env={parsedEnv.data}
      role={result.data.authz.role}
      initialFlags={result.data.flags}
      playgroundSlot={
        <EvaluationPlayground
          orgSlug={result.data.authz.orgSlug}
          env={parsedEnv.data}
          role={result.data.authz.role}
          initialApiKey={apiKeyDoc?.previewKey ?? null}
          flagsSignature={flagsSignature}
        />
      }
    />
  );
}
