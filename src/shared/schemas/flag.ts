import { z } from "zod";
import { environmentSchema, flagKeySchema, orgSlugSchema } from "./common";

export const targetingAttributeSchema = z.enum(["country", "plan", "emailDomain"]);
export type TargetingAttribute = z.infer<typeof targetingAttributeSchema>;

export const targetingOperatorSchema = z.enum(["eq", "neq", "in", "endsWith"]);
export type TargetingOperator = z.infer<typeof targetingOperatorSchema>;

export const targetingRuleSchema = z.object({
  id: z.string().min(1),
  attribute: targetingAttributeSchema,
  operator: targetingOperatorSchema,
  values: z.array(z.string().trim().min(1)).min(1),
  serve: z.boolean(),
});
export type TargetingRule = z.infer<typeof targetingRuleSchema>;

export const featureFlagSchema = z.object({
  id: z.string().min(1),
  orgId: z.string().min(1),
  env: environmentSchema,
  key: flagKeySchema,
  name: z.string().min(1).max(100),
  description: z.string().max(400),
  enabled: z.boolean(),
  rolloutPercentage: z.number().int().min(0).max(100),
  rules: z.array(targetingRuleSchema),
  updatedBy: z.string().min(1),
  updatedAt: z.string().datetime(),
  createdAt: z.string().datetime(),
});
export type FeatureFlag = z.infer<typeof featureFlagSchema>;

export const toggleFlagInputSchema = z.object({
  orgSlug: orgSlugSchema,
  env: environmentSchema,
  flagKey: flagKeySchema,
  enabled: z.boolean(),
});
export type ToggleFlagInput = z.infer<typeof toggleFlagInputSchema>;

export const createFlagInputSchema = z.object({
  orgSlug: orgSlugSchema,
  env: environmentSchema,
  key: flagKeySchema,
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(400).default(""),
  enabled: z.boolean().default(false),
  rolloutPercentage: z.number().int().min(0).max(100).default(0),
  rules: z.array(targetingRuleSchema).default([]),
});
export type CreateFlagInput = z.infer<typeof createFlagInputSchema>;

export const updateFlagInputSchema = z.object({
  orgSlug: orgSlugSchema,
  env: environmentSchema,
  flagKey: flagKeySchema,
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(400),
  enabled: z.boolean(),
  rolloutPercentage: z.number().int().min(0).max(100),
  rules: z.array(targetingRuleSchema),
});
export type UpdateFlagInput = z.infer<typeof updateFlagInputSchema>;

export const evaluationContextSchema = z.object({
  userId: z.string().trim().min(1).max(128),
  country: z.string().trim().max(64).optional(),
  plan: z.string().trim().max(64).optional(),
  emailDomain: z.string().trim().max(128).optional(),
});
export type EvaluationContext = z.infer<typeof evaluationContextSchema>;
