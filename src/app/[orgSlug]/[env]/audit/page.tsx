import { notFound, redirect } from "next/navigation";
import { getAuditEntries, verifyAuditChain } from "@/server/dal/audit-log";
import { requireOrgAccess } from "@/server/dal/authz";
import { environmentSchema } from "@/shared/schemas/common";
import { AuditInspector } from "./audit-inspector";

type AuditPageProps = {
  params: Promise<{ orgSlug: string; env: string }>;
};

export default async function AuditPage({ params }: AuditPageProps) {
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
      redirect(`/login?redirect=/${orgSlug}/${parsedEnv.data}/audit`);
    }
    notFound();
  }

  const [entries, verification] = await Promise.all([
    getAuditEntries({ orgId: access.data.orgId, limit: 100 }),
    verifyAuditChain(access.data.orgId),
  ]);

  return (
    <AuditInspector
      orgSlug={access.data.orgSlug}
      initialEntries={entries}
      initialVerification={verification}
    />
  );
}
