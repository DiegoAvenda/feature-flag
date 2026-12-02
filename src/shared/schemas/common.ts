import { z } from "zod";

export const environmentSchema = z.enum(["production", "staging"]);
export type Environment = z.infer<typeof environmentSchema>;

export const orgRoleSchema = z.enum(["owner", "developer", "viewer"]);
export type OrgRole = z.infer<typeof orgRoleSchema>;

export const orgSlugSchema = z
  .string()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, and hyphens");

export const flagKeySchema = z
  .string()
  .min(2)
  .max(64)
  .regex(
    /^[a-z0-9][a-z0-9-_]*$/,
    "Flag key must be lowercase alphanumeric with hyphens/underscores",
  );
