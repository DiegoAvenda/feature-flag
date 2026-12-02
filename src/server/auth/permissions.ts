import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements, ownerAc } from "better-auth/plugins/organization/access";
import type { Environment, OrgRole } from "@/shared/schemas/common";

export const accessStatement = {
  ...defaultStatements,
  flag: ["read", "writeStaging", "writeProduction"],
  apiKey: ["read", "rotate"],
} as const;

export const accessControl = createAccessControl(accessStatement);

export const ownerRole = accessControl.newRole({
  ...ownerAc.statements,
  flag: ["read", "writeStaging", "writeProduction"],
  apiKey: ["read", "rotate"],
});

export const developerRole = accessControl.newRole({
  organization: [],
  member: [],
  invitation: [],
  team: [],
  ac: ["read"],
  flag: ["read", "writeStaging"],
  apiKey: ["read"],
});

export const viewerRole = accessControl.newRole({
  organization: [],
  member: [],
  invitation: [],
  team: [],
  ac: ["read"],
  flag: ["read"],
  apiKey: [],
});

const ROLE_WEIGHT: Record<OrgRole, number> = {
  viewer: 1,
  developer: 2,
  owner: 3,
};

export function hasMinimumRole(role: OrgRole, minimumRole: OrgRole): boolean {
  return ROLE_WEIGHT[role] >= ROLE_WEIGHT[minimumRole];
}

export function canMutateEnvironment(role: OrgRole, env: Environment): boolean {
  if (role === "owner") {
    return true;
  }
  if (role === "developer") {
    return env === "staging";
  }
  return false;
}
