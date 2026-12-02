import { describe, expect, it } from "vitest";
import { computeRolloutBucket, evaluateFlag } from "@/shared/evaluator/evaluate-flag";
import type { FeatureFlag } from "@/shared/schemas/flag";

const baseFlag: FeatureFlag = {
  id: "flag-1",
  orgId: "org-acme",
  env: "production",
  key: "ai-checkout-v2",
  name: "AI Checkout Assistant v2",
  description: "Test flag",
  enabled: true,
  rolloutPercentage: 25,
  rules: [
    {
      id: "rule-ent",
      attribute: "plan",
      operator: "eq",
      values: ["enterprise"],
      serve: true,
    },
    {
      id: "rule-internal",
      attribute: "emailDomain",
      operator: "endsWith",
      values: ["acme.dev"],
      serve: true,
    },
  ],
  updatedBy: "user-1",
  updatedAt: "2026-11-26T12:00:00.000Z",
  createdAt: "2026-11-26T12:00:00.000Z",
};

describe("Deterministic evaluation & rollout engine", () => {
  it("produces deterministic FNV-1a buckets in range 0..99", () => {
    const first = computeRolloutBucket("ai-checkout-v2", "user-42");
    const second = computeRolloutBucket("ai-checkout-v2", "user-42");

    expect(first).toBe(second);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThan(100);
  });

  it("short-circuits with KILL_SWITCH_OFF when flag.enabled is false", () => {
    const disabledFlag: FeatureFlag = {
      ...baseFlag,
      enabled: false,
      rolloutPercentage: 100,
    };

    const result = evaluateFlag(disabledFlag, {
      userId: "user-1",
      plan: "enterprise",
      emailDomain: "acme.dev",
    });

    expect(result.value).toBe(false);
    expect(result.reason).toBe("KILL_SWITCH_OFF");
    expect(result.matchedRuleId).toBeNull();
  });

  it("matches targeting rules before percentage rollout", () => {
    const result = evaluateFlag(
      { ...baseFlag, rolloutPercentage: 0 },
      { userId: "user-999", plan: "enterprise" },
    );

    expect(result.value).toBe(true);
    expect(result.reason).toBe("RULE_MATCH");
    expect(result.matchedRuleId).toBe("rule-ent");
  });

  it("evaluates percentage rollout consistently when no rules match", () => {
    const bucket = computeRolloutBucket("ai-checkout-v2", "user-rollout-sample");
    const belowThreshold = evaluateFlag(
      { ...baseFlag, rules: [], rolloutPercentage: bucket + 1 },
      { userId: "user-rollout-sample" },
    );
    const atThreshold = evaluateFlag(
      { ...baseFlag, rules: [], rolloutPercentage: bucket },
      { userId: "user-rollout-sample" },
    );

    expect(belowThreshold.value).toBe(true);
    expect(belowThreshold.reason).toBe("ROLLOUT_MATCH");
    expect(atThreshold.value).toBe(false);
    expect(atThreshold.reason).toBe("ROLLOUT_MISS");
  });

  it("supports in and neq attribute operators case-insensitively", () => {
    const countryFlag: FeatureFlag = {
      ...baseFlag,
      rolloutPercentage: 0,
      rules: [
        {
          id: "rule-geo",
          attribute: "country",
          operator: "in",
          values: ["US", "CA"],
          serve: true,
        },
        {
          id: "rule-not-free",
          attribute: "plan",
          operator: "neq",
          values: ["free"],
          serve: true,
        },
      ],
    };

    expect(evaluateFlag(countryFlag, { userId: "u1", country: "ca", plan: "free" })).toMatchObject({
      value: true,
      matchedRuleId: "rule-geo",
    });

    expect(evaluateFlag(countryFlag, { userId: "u1", country: "FR", plan: "pro" })).toMatchObject({
      value: true,
      matchedRuleId: "rule-not-free",
    });

    expect(evaluateFlag(countryFlag, { userId: "u1", country: "FR", plan: "free" })).toMatchObject({
      value: false,
      reason: "ROLLOUT_MISS",
    });
  });
});
