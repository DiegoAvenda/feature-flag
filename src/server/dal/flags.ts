import { cacheLife, cacheTag } from "next/cache";
import { type AuthorizedOrgContext, requireOrgAccess } from "@/server/dal/authz";
import { type DalResult, dalErr, dalOk } from "@/server/dal/errors";
import {
  type ApiKeyDocument,
  ensureDbIndexes,
  getApiKeysCollection,
  getFlagsCollection,
} from "@/server/db/client";
import type { Environment } from "@/shared/schemas/common";
import { type FeatureFlag, featureFlagSchema } from "@/shared/schemas/flag";

export function getFlagsCacheTag(orgId: string, env: Environment): string {
  return `flags:${orgId}:${env}`;
}

function toFeatureFlag(doc: FeatureFlag & { _id?: unknown }): FeatureFlag {
  const { _id: _ignored, ...rest } = doc;
  return featureFlagSchema.parse(rest);
}

/**
 * Portable cached read using Next.js 16 `'use cache'` + `cacheTag`.
 * Invalidated immediately on mutations via `updateTag("flags:<orgId>:<env>")`.
 */
export async function getCachedFlagsByOrgEnv(
  orgId: string,
  env: Environment,
): Promise<FeatureFlag[]> {
  "use cache";
  cacheTag(getFlagsCacheTag(orgId, env));
  cacheLife("hours");

  await ensureDbIndexes();
  const docs = await getFlagsCollection().find({ orgId, env }).sort({ key: 1 }).toArray();

  return docs.map((doc) => toFeatureFlag(doc));
}

export async function getCachedFlagByKey(
  orgId: string,
  env: Environment,
  flagKey: string,
): Promise<FeatureFlag | null> {
  "use cache";
  cacheTag(getFlagsCacheTag(orgId, env));
  cacheLife("hours");

  const flags = await getCachedFlagsByOrgEnv(orgId, env);
  return flags.find((flag) => flag.key === flagKey) ?? null;
}

export async function listFlagsForOrgEnv(input: {
  orgSlug: string;
  env: Environment;
}): Promise<DalResult<{ authz: AuthorizedOrgContext; flags: FeatureFlag[] }>> {
  const access = await requireOrgAccess({
    orgSlug: input.orgSlug,
    minimumRole: "viewer",
  });
  if (!access.ok) {
    return access;
  }

  const flags = await getCachedFlagsByOrgEnv(access.data.orgId, input.env);
  return dalOk({ authz: access.data, flags });
}

export async function getFlagForOrgEnv(input: {
  orgSlug: string;
  env: Environment;
  flagKey: string;
}): Promise<DalResult<{ authz: AuthorizedOrgContext; flag: FeatureFlag }>> {
  const access = await requireOrgAccess({
    orgSlug: input.orgSlug,
    minimumRole: "viewer",
  });
  if (!access.ok) {
    return access;
  }

  const flag = await getCachedFlagByKey(access.data.orgId, input.env, input.flagKey);
  if (!flag) {
    return dalErr("NOT_FOUND", `Flag "${input.flagKey}" does not exist in "${input.env}".`);
  }

  return dalOk({ authz: access.data, flag });
}

export async function getApiKeyPreviewForOrgEnv(input: {
  orgId: string;
  env: Environment;
}): Promise<Pick<ApiKeyDocument, "id" | "name" | "keyPrefix" | "previewKey" | "createdAt"> | null> {
  await ensureDbIndexes();
  const doc = await getApiKeysCollection().findOne(
    { orgId: input.orgId, env: input.env },
    { sort: { createdAt: -1 } },
  );
  if (!doc) {
    return null;
  }
  return {
    id: doc.id,
    name: doc.name,
    keyPrefix: doc.keyPrefix,
    previewKey: doc.previewKey,
    createdAt: doc.createdAt,
  };
}
