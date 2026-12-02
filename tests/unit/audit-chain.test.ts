import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { computeAuditHash, GENESIS_HASH, verifyAuditEntriesChain } from "@/server/dal/audit-hash";
import type { AuditEntry } from "@/shared/schemas/audit";

function buildEntry(params: {
  id: string;
  previousHash: string;
  action: AuditEntry["action"];
  resourceKey: string;
  diff: Record<string, unknown>;
  timestamp: string;
}): AuditEntry {
  const orgId = "org-acme";
  const env = "production" as const;
  const actorId = "user-owner-1";

  const hash = computeAuditHash({
    previousHash: params.previousHash,
    orgId,
    env,
    actorId,
    action: params.action,
    resourceKey: params.resourceKey,
    diff: params.diff,
    timestamp: params.timestamp,
  });

  return {
    id: params.id,
    orgId,
    env,
    actorId,
    actorEmail: "owner@acme.dev",
    actorRole: "owner",
    action: params.action,
    resourceKey: params.resourceKey,
    diff: params.diff,
    timestamp: params.timestamp,
    previousHash: params.previousHash,
    hash,
  };
}

describe("Audit Log SHA-256 hash chain", () => {
  it("computes the exact SHA-256 preimage specification", () => {
    const preimage =
      GENESIS_HASH +
      "org-acme" +
      "production" +
      "user-owner-1" +
      "flag.toggled" +
      "ai-checkout-v2" +
      JSON.stringify({ enabled: true }) +
      "2026-11-26T12:00:00.000Z";

    const expected = createHash("sha256").update(preimage).digest("hex");
    const actual = computeAuditHash({
      previousHash: GENESIS_HASH,
      orgId: "org-acme",
      env: "production",
      actorId: "user-owner-1",
      action: "flag.toggled",
      resourceKey: "ai-checkout-v2",
      diff: { enabled: true },
      timestamp: "2026-11-26T12:00:00.000Z",
    });

    expect(actual).toBe(expected);
  });

  it("verifies an untampered multi-entry chain starting from GENESIS", () => {
    const e1 = buildEntry({
      id: "audit-1",
      previousHash: GENESIS_HASH,
      action: "flag.created",
      resourceKey: "ai-checkout-v2",
      diff: { enabled: false, rolloutPercentage: 0 },
      timestamp: "2026-11-26T12:00:00.000Z",
    });

    const e2 = buildEntry({
      id: "audit-2",
      previousHash: e1.hash,
      action: "flag.toggled",
      resourceKey: "ai-checkout-v2",
      diff: { enabled: true },
      timestamp: "2026-11-26T12:05:00.000Z",
    });

    const e3 = buildEntry({
      id: "audit-3",
      previousHash: e2.hash,
      action: "flag.updated",
      resourceKey: "ai-checkout-v2",
      diff: { rolloutPercentage: 25 },
      timestamp: "2026-11-26T12:10:00.000Z",
    });

    const result = verifyAuditEntriesChain([e1, e2, e3]);
    expect(result).toEqual({
      valid: true,
      checkedCount: 3,
      headHash: e3.hash,
      brokenAtEntryId: null,
      reason: null,
    });
  });

  it("detects payload tampering in any historical entry", () => {
    const e1 = buildEntry({
      id: "audit-1",
      previousHash: GENESIS_HASH,
      action: "flag.created",
      resourceKey: "ai-checkout-v2",
      diff: { enabled: false },
      timestamp: "2026-11-26T12:00:00.000Z",
    });

    const e2 = buildEntry({
      id: "audit-2",
      previousHash: e1.hash,
      action: "flag.toggled",
      resourceKey: "ai-checkout-v2",
      diff: { enabled: true },
      timestamp: "2026-11-26T12:05:00.000Z",
    });

    // Mutate e1.diff silently in storage without updating hashes
    const tamperedE1: AuditEntry = {
      ...e1,
      diff: { enabled: true },
    };

    const result = verifyAuditEntriesChain([tamperedE1, e2]);
    expect(result.valid).toBe(false);
    expect(result.brokenAtEntryId).toBe("audit-1");
    expect(result.reason).toContain("Hash mismatch");
  });

  it("detects deleted or reordered entries via broken previousHash link", () => {
    const e1 = buildEntry({
      id: "audit-1",
      previousHash: GENESIS_HASH,
      action: "flag.created",
      resourceKey: "ai-checkout-v2",
      diff: { enabled: false },
      timestamp: "2026-11-26T12:00:00.000Z",
    });

    const e2 = buildEntry({
      id: "audit-2",
      previousHash: e1.hash,
      action: "flag.toggled",
      resourceKey: "ai-checkout-v2",
      diff: { enabled: true },
      timestamp: "2026-11-26T12:05:00.000Z",
    });

    // Suppose e1 was deleted from DB leaving only e2
    const result = verifyAuditEntriesChain([e2]);
    expect(result.valid).toBe(false);
    expect(result.brokenAtEntryId).toBe("audit-2");
    expect(result.reason).toContain("Broken previousHash link");
  });
});
