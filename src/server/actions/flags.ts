"use server";

import { randomUUID } from "node:crypto";
import { updateTag } from "next/cache";
import { hashApiKey } from "@/server/dal/audit-hash";
import { appendAuditEntry } from "@/server/dal/audit-log";
import { requireOrgAccess } from "@/server/dal/authz";
import { type DalResult, dalErr, dalOk } from "@/server/dal/errors";
import { getFlagsCacheTag } from "@/server/dal/flags";
import { ensureDbIndexes, getApiKeysCollection, getFlagsCollection } from "@/server/db/client";
import { type Environment, environmentSchema, orgSlugSchema } from "@/shared/schemas/common";
import {
  type CreateFlagInput,
  createFlagInputSchema,
  type FeatureFlag,
  type ToggleFlagInput,
  toggleFlagInputSchema,
  type UpdateFlagInput,
  updateFlagInputSchema,
} from "@/shared/schemas/flag";

export async function toggleFlagAction(rawInput: ToggleFlagInput): Promise<DalResult<FeatureFlag>> {
  const parsed = toggleFlagInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return dalErr("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid toggle input.");
  }

  const { orgSlug, env, flagKey, enabled } = parsed.data;
  const access = await requireOrgAccess({
    orgSlug,
    minimumRole: "developer",
    env,
    mutationResourceKey: flagKey,
    mutationAction: "flag.toggled",
  });
  if (!access.ok) {
    return access;
  }

  await ensureDbIndexes();
  const flags = getFlagsCollection();
  const existing = await flags.findOne({ orgId: access.data.orgId, env, key: flagKey });
  if (!existing) {
    return dalErr("NOT_FOUND", `Flag "${flagKey}" not found in "${env}".`);
  }

  const now = new Date().toISOString();
  await flags.updateOne(
    { orgId: access.data.orgId, env, key: flagKey },
    {
      $set: {
        enabled,
        updatedBy: access.data.userId,
        updatedAt: now,
      },
    },
  );

  await appendAuditEntry({
    orgId: access.data.orgId,
    env,
    actorId: access.data.userId,
    actorEmail: access.data.userEmail,
    actorRole: access.data.role,
    action: "flag.toggled",
    resourceKey: flagKey,
    diff: {
      before: { enabled: existing.enabled },
      after: { enabled },
    },
  });

  updateTag(getFlagsCacheTag(access.data.orgId, env));

  const { _id: _ignored, ...rest } = existing;
  return dalOk({
    ...rest,
    enabled,
    updatedBy: access.data.userId,
    updatedAt: now,
  });
}

export async function createFlagAction(rawInput: CreateFlagInput): Promise<DalResult<FeatureFlag>> {
  const parsed = createFlagInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return dalErr("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid flag payload.");
  }

  const data = parsed.data;
  const access = await requireOrgAccess({
    orgSlug: data.orgSlug,
    minimumRole: "developer",
    env: data.env,
    mutationResourceKey: data.key,
    mutationAction: "flag.created",
  });
  if (!access.ok) {
    return access;
  }

  await ensureDbIndexes();
  const flags = getFlagsCollection();
  const duplicate = await flags.findOne({
    orgId: access.data.orgId,
    env: data.env,
    key: data.key,
  });
  if (duplicate) {
    return dalErr("CONFLICT", `Flag "${data.key}" already exists in "${data.env}".`);
  }

  const now = new Date().toISOString();
  const created: FeatureFlag = {
    id: randomUUID(),
    orgId: access.data.orgId,
    env: data.env,
    key: data.key,
    name: data.name,
    description: data.description,
    enabled: data.enabled,
    rolloutPercentage: data.rolloutPercentage,
    rules: data.rules,
    updatedBy: access.data.userId,
    updatedAt: now,
    createdAt: now,
  };

  await flags.insertOne({ ...created });

  await appendAuditEntry({
    orgId: access.data.orgId,
    env: data.env,
    actorId: access.data.userId,
    actorEmail: access.data.userEmail,
    actorRole: access.data.role,
    action: "flag.created",
    resourceKey: created.key,
    diff: {
      enabled: created.enabled,
      rolloutPercentage: created.rolloutPercentage,
      rulesCount: created.rules.length,
    },
  });

  updateTag(getFlagsCacheTag(access.data.orgId, data.env));
  return dalOk(created);
}

export async function updateFlagAction(rawInput: UpdateFlagInput): Promise<DalResult<FeatureFlag>> {
  const parsed = updateFlagInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return dalErr("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid update payload.");
  }

  const data = parsed.data;
  const access = await requireOrgAccess({
    orgSlug: data.orgSlug,
    minimumRole: "developer",
    env: data.env,
    mutationResourceKey: data.flagKey,
    mutationAction: "flag.updated",
  });
  if (!access.ok) {
    return access;
  }

  await ensureDbIndexes();
  const flags = getFlagsCollection();
  const existing = await flags.findOne({
    orgId: access.data.orgId,
    env: data.env,
    key: data.flagKey,
  });
  if (!existing) {
    return dalErr("NOT_FOUND", `Flag "${data.flagKey}" not found in "${data.env}".`);
  }

  const now = new Date().toISOString();
  await flags.updateOne(
    { orgId: access.data.orgId, env: data.env, key: data.flagKey },
    {
      $set: {
        name: data.name,
        description: data.description,
        enabled: data.enabled,
        rolloutPercentage: data.rolloutPercentage,
        rules: data.rules,
        updatedBy: access.data.userId,
        updatedAt: now,
      },
    },
  );

  await appendAuditEntry({
    orgId: access.data.orgId,
    env: data.env,
    actorId: access.data.userId,
    actorEmail: access.data.userEmail,
    actorRole: access.data.role,
    action: "flag.updated",
    resourceKey: data.flagKey,
    diff: {
      before: {
        enabled: existing.enabled,
        rolloutPercentage: existing.rolloutPercentage,
        rulesCount: existing.rules.length,
      },
      after: {
        enabled: data.enabled,
        rolloutPercentage: data.rolloutPercentage,
        rulesCount: data.rules.length,
      },
    },
  });

  updateTag(getFlagsCacheTag(access.data.orgId, data.env));

  const { _id: _ignored, ...rest } = existing;
  return dalOk({
    ...rest,
    name: data.name,
    description: data.description,
    enabled: data.enabled,
    rolloutPercentage: data.rolloutPercentage,
    rules: data.rules,
    updatedBy: access.data.userId,
    updatedAt: now,
  });
}

export async function rotateApiKeyAction(input: {
  orgSlug: string;
  env: Environment;
}): Promise<DalResult<{ rawKey: string }>> {
  const parsedSlug = orgSlugSchema.safeParse(input.orgSlug);
  const parsedEnv = environmentSchema.safeParse(input.env);
  if (!parsedSlug.success || !parsedEnv.success) {
    return dalErr("VALIDATION_ERROR", "Invalid organization or environment.");
  }

  const access = await requireOrgAccess({
    orgSlug: parsedSlug.data,
    minimumRole: "owner",
    env: parsedEnv.data,
    mutationResourceKey: `sdk-key:${parsedEnv.data}`,
    mutationAction: "api_key.rotated",
  });
  if (!access.ok) {
    return access;
  }

  await ensureDbIndexes();
  const prefix = parsedEnv.data === "production" ? "ff_prod_" : "ff_stag_";
  const rawKey = `${prefix}${randomUUID().replaceAll("-", "").slice(0, 24)}`;
  const keyHash = hashApiKey(rawKey);
  const now = new Date().toISOString();

  const apiKeys = getApiKeysCollection();
  await apiKeys.deleteMany({ orgId: access.data.orgId, env: parsedEnv.data });
  await apiKeys.insertOne({
    id: randomUUID(),
    orgId: access.data.orgId,
    env: parsedEnv.data,
    name: `${parsedEnv.data === "production" ? "Production" : "Staging"} SDK Key`,
    keyPrefix: prefix,
    keyHash,
    previewKey: rawKey,
    createdBy: access.data.userId,
    createdAt: now,
  });

  await appendAuditEntry({
    orgId: access.data.orgId,
    env: parsedEnv.data,
    actorId: access.data.userId,
    actorEmail: access.data.userEmail,
    actorRole: access.data.role,
    action: "api_key.rotated",
    resourceKey: `sdk-key:${parsedEnv.data}`,
    diff: { keyPrefix: prefix, rotatedAt: now },
  });

  return dalOk({ rawKey });
}
