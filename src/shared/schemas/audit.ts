import { z } from "zod";
import { environmentSchema, orgRoleSchema } from "./common";

export const auditActionSchema = z.enum([
  "flag.created",
  "flag.toggled",
  "flag.updated",
  "flag.deleted",
  "authz.denied",
  "api_key.rotated",
]);
export type AuditAction = z.infer<typeof auditActionSchema>;

export const auditEntrySchema = z.object({
  id: z.string().min(1),
  orgId: z.string().min(1),
  env: environmentSchema,
  actorId: z.string().min(1),
  actorEmail: z.string().min(1),
  actorRole: orgRoleSchema,
  action: auditActionSchema,
  resourceKey: z.string().min(1),
  diff: z.record(z.string(), z.unknown()),
  timestamp: z.string().datetime(),
  previousHash: z.string().min(1),
  hash: z.string().length(64),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export const auditVerificationResultSchema = z.object({
  valid: z.boolean(),
  checkedCount: z.number().int().nonnegative(),
  headHash: z.string().nullable(),
  brokenAtEntryId: z.string().nullable(),
  reason: z.string().nullable(),
});
export type AuditVerificationResult = z.infer<typeof auditVerificationResultSchema>;
