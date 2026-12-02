import { headers } from "next/headers";
import { auth } from "@/server/auth/auth";
import { canMutateEnvironment, hasMinimumRole } from "@/server/auth/permissions";
import { appendAuditEntry } from "@/server/dal/audit-log";
import { type DalResult, dalErr, dalOk } from "@/server/dal/errors";
import { getDb } from "@/server/db/client";
import {
  type Environment,
  type OrgRole,
  orgRoleSchema,
  orgSlugSchema,
} from "@/shared/schemas/common";

export type AuthorizedOrgContext = {
  userId: string;
  userEmail: string;
  userName: string;
  orgId: string;
  orgSlug: string;
  orgName: string;
  role: OrgRole;
};

export type RequireOrgAccessInput = {
  orgSlug: string;
  minimumRole: OrgRole;
  env?: Environment;
  mutationResourceKey?: string;
  mutationAction?: string;
};

/**
 * Centralized Data Access Layer security boundary.
 * Every Server Component, Server Action, and protected Route Handler must call this
 * before reading or mutating any tenant resource.
 */
export async function requireOrgAccess(
  input: RequireOrgAccessInput,
): Promise<DalResult<AuthorizedOrgContext>> {
  const parsedSlug = orgSlugSchema.safeParse(input.orgSlug);
  if (!parsedSlug.success) {
    return dalErr("VALIDATION_ERROR", "Invalid organization slug.");
  }

  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session?.user) {
    return dalErr("UNAUTHENTICATED", "Authentication required. Please sign in.");
  }

  const db = getDb();
  const orgDoc = await db
    .collection<{ id?: string; _id?: unknown; name?: string; slug?: string }>("organization")
    .findOne({ slug: parsedSlug.data });

  if (!orgDoc) {
    return dalErr("NOT_FOUND", `Organization "${parsedSlug.data}" was not found.`);
  }

  const orgId = typeof orgDoc.id === "string" ? orgDoc.id : String(orgDoc._id);
  const orgName = typeof orgDoc.name === "string" ? orgDoc.name : parsedSlug.data;

  const memberDoc = await db.collection<{ role?: string }>("member").findOne({
    organizationId: orgId,
    userId: session.user.id,
  });

  if (!memberDoc) {
    return dalErr("FORBIDDEN", "You are not a member of this organization.");
  }

  const parsedRole = orgRoleSchema.safeParse(memberDoc.role);
  if (!parsedRole.success) {
    return dalErr("FORBIDDEN", "Unrecognized organization role.");
  }

  const role = parsedRole.data;
  const isMutation = Boolean(input.mutationAction || input.env);

  if (!hasMinimumRole(role, input.minimumRole)) {
    if (isMutation) {
      await appendAuditEntry({
        orgId,
        env: input.env ?? "production",
        actorId: session.user.id,
        actorEmail: session.user.email,
        actorRole: role,
        action: "authz.denied",
        resourceKey: input.mutationResourceKey ?? "unknown",
        diff: {
          reason: `Role "${role}" lacks minimum required role "${input.minimumRole}"`,
          attemptedAction: input.mutationAction ?? "mutation",
        },
      });
    }
    return dalErr(
      "FORBIDDEN",
      `Role "${role}" cannot perform this action (requires "${input.minimumRole}").`,
    );
  }

  if (input.mutationAction && input.env && !canMutateEnvironment(role, input.env)) {
    await appendAuditEntry({
      orgId,
      env: input.env,
      actorId: session.user.id,
      actorEmail: session.user.email,
      actorRole: role,
      action: "authz.denied",
      resourceKey: input.mutationResourceKey ?? "unknown",
      diff: {
        reason: `Role "${role}" is blocked from mutating "${input.env}" environment`,
        attemptedAction: input.mutationAction,
      },
    });
    return dalErr("FORBIDDEN", `Role "${role}" is blocked from modifying "${input.env}" flags.`);
  }

  return dalOk({
    userId: session.user.id,
    userEmail: session.user.email,
    userName: session.user.name,
    orgId,
    orgSlug: parsedSlug.data,
    orgName,
    role,
  });
}
