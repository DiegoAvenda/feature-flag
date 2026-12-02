import { createHash } from "node:crypto";
import type { AuditAction, AuditEntry, AuditVerificationResult } from "@/shared/schemas/audit";
import type { Environment } from "@/shared/schemas/common";

export const GENESIS_HASH = "GENESIS";

export type HashPayloadInput = {
  previousHash: string;
  orgId: string;
  env: Environment;
  actorId: string;
  action: AuditAction;
  resourceKey: string;
  diff: Record<string, unknown>;
  timestamp: string;
};

/**
 * Computes the deterministic SHA-256 chain link for an audit entry.
 * Formula: SHA256(previousHash + orgId + env + actorId + action + resourceKey + JSON.stringify(diff) + timestamp)
 */
export function computeAuditHash(input: HashPayloadInput): string {
  const preimage =
    input.previousHash +
    input.orgId +
    input.env +
    input.actorId +
    input.action +
    input.resourceKey +
    JSON.stringify(input.diff) +
    input.timestamp;

  return createHash("sha256").update(preimage).digest("hex");
}

/**
 * Pure verifier for an ordered sequence (oldest -> newest) of audit entries.
 */
export function verifyAuditEntriesChain(entries: readonly AuditEntry[]): AuditVerificationResult {
  if (entries.length === 0) {
    return {
      valid: true,
      checkedCount: 0,
      headHash: null,
      brokenAtEntryId: null,
      reason: null,
    };
  }

  let expectedPreviousHash = GENESIS_HASH;

  for (const entry of entries) {
    if (entry.previousHash !== expectedPreviousHash) {
      return {
        valid: false,
        checkedCount: entries.length,
        headHash: entries[entries.length - 1]?.hash ?? null,
        brokenAtEntryId: entry.id,
        reason: `Broken previousHash link at entry ${entry.id}: expected ${expectedPreviousHash}, got ${entry.previousHash}`,
      };
    }

    const expectedHash = computeAuditHash({
      previousHash: entry.previousHash,
      orgId: entry.orgId,
      env: entry.env,
      actorId: entry.actorId,
      action: entry.action,
      resourceKey: entry.resourceKey,
      diff: entry.diff,
      timestamp: entry.timestamp,
    });

    if (entry.hash !== expectedHash) {
      return {
        valid: false,
        checkedCount: entries.length,
        headHash: entries[entries.length - 1]?.hash ?? null,
        brokenAtEntryId: entry.id,
        reason: `Hash mismatch at entry ${entry.id}: payload was tampered with after append`,
      };
    }

    expectedPreviousHash = entry.hash;
  }

  return {
    valid: true,
    checkedCount: entries.length,
    headHash: expectedPreviousHash,
    brokenAtEntryId: null,
    reason: null,
  };
}

export function hashApiKey(rawKey: string): string {
  return createHash("sha256").update(rawKey).digest("hex");
}
