import type { Environment } from "@/shared/schemas/common";
import type { EvaluationContext, FeatureFlag, TargetingRule } from "@/shared/schemas/flag";

export type EvaluationReason = "KILL_SWITCH_OFF" | "RULE_MATCH" | "ROLLOUT_MATCH" | "ROLLOUT_MISS";

export type FlagEvaluationResult = {
  key: string;
  env: Environment;
  value: boolean;
  reason: EvaluationReason;
  bucket: number;
  rolloutPercentage: number;
  matchedRuleId: string | null;
};

/**
 * Pure deterministic 32-bit FNV-1a hash of `${flagKey}:${userId}` mapped to [0, 99].
 * Ensures consistent sticky bucketing across edge, Node, and browser runtimes.
 */
export function computeRolloutBucket(flagKey: string, userId: string): number {
  const input = `${flagKey}:${userId}`;
  let hash = 0x811c9dc5;

  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return (hash >>> 0) % 100;
}

function getContextAttributeValue(
  context: EvaluationContext,
  attribute: TargetingRule["attribute"],
): string | undefined {
  if (attribute === "country") {
    return context.country;
  }
  if (attribute === "plan") {
    return context.plan;
  }
  return context.emailDomain;
}

function matchesRule(rule: TargetingRule, context: EvaluationContext): boolean {
  const rawValue = getContextAttributeValue(context, rule.attribute);
  if (!rawValue) {
    return false;
  }

  const normalizedActual = rawValue.trim().toLowerCase();
  const normalizedTargets = rule.values.map((item) => item.trim().toLowerCase());

  if (rule.operator === "eq") {
    return normalizedActual === normalizedTargets[0];
  }
  if (rule.operator === "neq") {
    return normalizedActual !== normalizedTargets[0];
  }
  if (rule.operator === "in") {
    return normalizedTargets.includes(normalizedActual);
  }
  return normalizedTargets.some((suffix) => normalizedActual.endsWith(suffix));
}

/**
 * Pure feature flag evaluation function.
 */
export function evaluateFlag(flag: FeatureFlag, context: EvaluationContext): FlagEvaluationResult {
  const bucket = computeRolloutBucket(flag.key, context.userId);

  if (!flag.enabled) {
    return {
      key: flag.key,
      env: flag.env,
      value: false,
      reason: "KILL_SWITCH_OFF",
      bucket,
      rolloutPercentage: flag.rolloutPercentage,
      matchedRuleId: null,
    };
  }

  for (const rule of flag.rules) {
    if (matchesRule(rule, context)) {
      return {
        key: flag.key,
        env: flag.env,
        value: rule.serve,
        reason: "RULE_MATCH",
        bucket,
        rolloutPercentage: flag.rolloutPercentage,
        matchedRuleId: rule.id,
      };
    }
  }

  const inRollout = bucket < flag.rolloutPercentage;
  return {
    key: flag.key,
    env: flag.env,
    value: inRollout,
    reason: inRollout ? "ROLLOUT_MATCH" : "ROLLOUT_MISS",
    bucket,
    rolloutPercentage: flag.rolloutPercentage,
    matchedRuleId: null,
  };
}

export function evaluateFlags(
  flags: readonly FeatureFlag[],
  context: EvaluationContext,
): FlagEvaluationResult[] {
  return flags.map((flag) => evaluateFlag(flag, context));
}
