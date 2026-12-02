import { randomUUID } from "node:crypto";
import { computeAuditHash, GENESIS_HASH, verifyAuditEntriesChain } from "@/server/dal/audit-hash";
import { ensureDbIndexes, getAuditLogCollection } from "@/server/db/client";
import {
  type AuditAction,
  type AuditEntry,
  type AuditVerificationResult,
  auditEntrySchema,
} from "@/shared/schemas/audit";
import type { Environment, OrgRole } from "@/shared/schemas/common";

export type AppendAuditInput = {
  orgId: string;
  env: Environment;
  actorId: string;
  actorEmail: string;
  actorRole: OrgRole;
  action: AuditAction;
  resourceKey: string;
  diff: Record<string, unknown>;
};

export type GetAuditEntriesInput = {
  orgId: string;
  env?: Environment;
  limit?: number;
};

function stripMongoId(doc: AuditEntry & { _id?: unknown }): AuditEntry {
  const { _id: _ignored, ...rest } = doc;
  return auditEntrySchema.parse(rest);
}

/**
 * Append-only audit repository write operation.
 * Computes a SHA-256 hash chaining to the prior entry's hash (or "GENESIS").
 * Intentionally exposes NO update or delete functions.
 */
export async function appendAuditEntry(input: AppendAuditInput): Promise<AuditEntry> {
  await ensureDbIndexes();
  const collection = getAuditLogCollection();

  const latestEntries = await collection
    .find({ orgId: input.orgId })
    .sort({ timestamp: -1, _id: -1 })
    .limit(1)
    .toArray();

  const previousHash = latestEntries[0]?.hash ?? GENESIS_HASH;
  const timestamp = new Date().toISOString();

  const hash = computeAuditHash({
    previousHash,
    orgId: input.orgId,
    env: input.env,
    actorId: input.actorId,
    action: input.action,
    resourceKey: input.resourceKey,
    diff: input.diff,
    timestamp,
  });

  const entry: AuditEntry = auditEntrySchema.parse({
    id: randomUUID(),
    orgId: input.orgId,
    env: input.env,
    actorId: input.actorId,
    actorEmail: input.actorEmail,
    actorRole: input.actorRole,
    action: input.action,
    resourceKey: input.resourceKey,
    diff: input.diff,
    timestamp,
    previousHash,
    hash,
  });

  await collection.insertOne({ ...entry });
  return entry;
}

/**
 * Reads audit log entries newest-first for dashboard display.
 */
export async function getAuditEntries(input: GetAuditEntriesInput): Promise<AuditEntry[]> {
  await ensureDbIndexes();
  const collection = getAuditLogCollection();

  const filter: { orgId: string; env?: Environment } = {
    orgId: input.orgId,
    ...(input.env ? { env: input.env } : {}),
  };

  const docs = await collection
    .find(filter)
    .sort({ timestamp: -1, _id: -1 })
    .limit(input.limit ?? 100)
    .toArray();

  return docs.map((doc) => stripMongoId(doc));
}

/**
 * Re-computes every SHA-256 link in chronological order (GENESIS -> head)
 * to prove no historical audit entry was modified, deleted, or reordered.
 */
export async function verifyAuditChain(orgId: string): Promise<AuditVerificationResult> {
  await ensureDbIndexes();
  const collection = getAuditLogCollection();

  const docs = await collection.find({ orgId }).sort({ timestamp: 1, _id: 1 }).toArray();

  const orderedEntries = docs.map((doc) => stripMongoId(doc));
  return verifyAuditEntriesChain(orderedEntries);
}
