import { notFound } from "next/navigation";
import { getFlagForOrgEnv } from "@/server/dal/flags";
import { environmentSchema } from "@/shared/schemas/common";
import { FlagDrawerSheet } from "./flag-drawer-sheet";

type FlagDrawerPageProps = {
  params: Promise<{ orgSlug: string; env: string; flagKey: string }>;
};

export default async function FlagDrawerPage({ params }: FlagDrawerPageProps) {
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
    notFound();
  }

  return (
    <FlagDrawerSheet
      orgSlug={result.data.authz.orgSlug}
      env={parsedEnv.data}
      role={result.data.authz.role}
      flag={result.data.flag}
    />
  );
}
