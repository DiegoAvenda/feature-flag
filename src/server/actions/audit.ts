"use server";

import { verifyAuditChain } from "@/server/dal/audit-log";
import { requireOrgAccess } from "@/server/dal/authz";
import { type DalResult, dalOk } from "@/server/dal/errors";
import type { AuditVerificationResult } from "@/shared/schemas/audit";

export async function verifyAuditChainAction(input: {
  orgSlug: string;
}): Promise<DalResult<AuditVerificationResult>> {
  const access = await requireOrgAccess({
    orgSlug: input.orgSlug,
    minimumRole: "viewer",
  });
  if (!access.ok) {
    return access;
  }

  const verification = await verifyAuditChain(access.data.orgId);
  return dalOk(verification);
}
