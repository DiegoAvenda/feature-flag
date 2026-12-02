import { randomUUID } from "node:crypto";
import { auth } from "@/server/auth/auth";
import { computeAuditHash, GENESIS_HASH, hashApiKey } from "@/server/dal/audit-hash";
import {
  ensureDbIndexes,
  getApiKeysCollection,
  getAuditLogCollection,
  getDb,
  getFlagsCollection,
  getMongoClient,
} from "@/server/db/client";
import type { OrgRole } from "@/shared/schemas/common";
import type { FeatureFlag } from "@/shared/schemas/flag";

type SeedUserSpec = {
  name: string;
  email: string;
  password: string;
  role: OrgRole;
};

function getSeedUsers(): SeedUserSpec[] {
  return [
    {
      name: "Alex Rivera",
      email: process.env.DEMO_OWNER_EMAIL ?? "owner@acme.dev",
      password: process.env.DEMO_OWNER_PASSWORD ?? "demo-owner-password-2026",
      role: "owner",
    },
    {
      name: "Jordan Blake",
      email: "developer@acme.dev",
      password: "demo-developer-password-2026",
      role: "developer",
    },
    {
      name: "Sam Chen",
      email: process.env.DEMO_VIEWER_EMAIL ?? "viewer@acme.dev",
      password: process.env.DEMO_VIEWER_PASSWORD ?? "demo-viewer-password-2026",
      role: "viewer",
    },
  ];
}

async function ensureUserExists(spec: SeedUserSpec): Promise<string> {
  const db = getDb();
  const usersCollection = db.collection("user");
  const existing = await usersCollection.findOne<{ id?: string; _id?: unknown }>({
    email: spec.email,
  });
  if (existing) {
    return typeof existing.id === "string" ? existing.id : String(existing._id);
  }

  try {
    const created = await auth.api.signUpEmail({
      body: {
        name: spec.name,
        email: spec.email,
        password: spec.password,
      },
    });
    if (created?.user?.id) {
      return created.user.id;
    }
  } catch {
    // User might already exist if a concurrent seed ran.
  }

  const fallback = await usersCollection.findOne<{ id?: string; _id?: unknown }>({
    email: spec.email,
  });
  if (!fallback) {
    throw new Error(`Failed to ensure seed user ${spec.email}`);
  }
  return typeof fallback.id === "string" ? fallback.id : String(fallback._id);
}

async function ensureAcmeOrganization(
  users: ReadonlyArray<{ id: string; spec: SeedUserSpec }>,
): Promise<string> {
  const db = getDb();
  const orgCollection = db.collection("organization");
  const memberCollection = db.collection("member");

  const existingOrg = await orgCollection.findOne<{ id?: string; _id?: unknown }>({
    slug: "acme-corp",
  });

  const orgId = existingOrg
    ? typeof existingOrg.id === "string"
      ? existingOrg.id
      : String(existingOrg._id)
    : randomUUID();

  if (!existingOrg) {
    await orgCollection.insertOne({
      id: orgId,
      name: "Acme Corp",
      slug: "acme-corp",
      createdAt: new Date(),
      metadata: JSON.stringify({ tier: "enterprise", region: "us-east-1" }),
    });
  }

  for (const { id: userId, spec } of users) {
    const existingMember = await memberCollection.findOne({
      organizationId: orgId,
      userId,
    });
    if (!existingMember) {
      await memberCollection.insertOne({
        id: randomUUID(),
        organizationId: orgId,
        userId,
        role: spec.role,
        createdAt: new Date(),
      });
    } else if (existingMember.role !== spec.role) {
      await memberCollection.updateOne(
        { organizationId: orgId, userId },
        { $set: { role: spec.role } },
      );
    }
  }

  return orgId;
}

async function seedFlags(orgId: string, ownerId: string): Promise<void> {
  const now = new Date().toISOString();
  const flagsCollection = getFlagsCollection();

  const initialFlags: FeatureFlag[] = [
    {
      id: randomUUID(),
      orgId,
      env: "production",
      key: "ai-checkout-v2",
      name: "AI Checkout Assistant v2",
      description: "Streams real-time cart upsell recommendations during enterprise checkout.",
      enabled: true,
      rolloutPercentage: 25,
      rules: [
        {
          id: "rule-enterprise-us",
          attribute: "plan",
          operator: "eq",
          values: ["enterprise"],
          serve: true,
        },
        {
          id: "rule-internal-domain",
          attribute: "emailDomain",
          operator: "endsWith",
          values: ["acme.dev"],
          serve: true,
        },
      ],
      updatedBy: ownerId,
      updatedAt: now,
      createdAt: now,
    },
    {
      id: randomUUID(),
      orgId,
      env: "production",
      key: "edge-canary-routing",
      name: "Edge Canary Routing",
      description: "Routes regional traffic through edge compute nodes with instant kill-switch.",
      enabled: true,
      rolloutPercentage: 10,
      rules: [
        {
          id: "rule-canary-countries",
          attribute: "country",
          operator: "in",
          values: ["US", "CA", "DE"],
          serve: true,
        },
      ],
      updatedBy: ownerId,
      updatedAt: now,
      createdAt: now,
    },
    {
      id: randomUUID(),
      orgId,
      env: "production",
      key: "billing-ledger-v3",
      name: "Immutable Billing Ledger v3",
      description: "Switches invoice finalization pipeline to double-entry event sourcing.",
      enabled: false,
      rolloutPercentage: 0,
      rules: [],
      updatedBy: ownerId,
      updatedAt: now,
      createdAt: now,
    },
    {
      id: randomUUID(),
      orgId,
      env: "staging",
      key: "ai-checkout-v2",
      name: "AI Checkout Assistant v2",
      description: "Staging rollout for cart upsell assistant before production promotion.",
      enabled: true,
      rolloutPercentage: 75,
      rules: [
        {
          id: "rule-staging-qa",
          attribute: "emailDomain",
          operator: "endsWith",
          values: ["acme.dev"],
          serve: true,
        },
      ],
      updatedBy: ownerId,
      updatedAt: now,
      createdAt: now,
    },
    {
      id: randomUUID(),
      orgId,
      env: "staging",
      key: "edge-canary-routing",
      name: "Edge Canary Routing",
      description: "Full soak test of edge canary traffic in staging.",
      enabled: true,
      rolloutPercentage: 100,
      rules: [],
      updatedBy: ownerId,
      updatedAt: now,
      createdAt: now,
    },
    {
      id: randomUUID(),
      orgId,
      env: "staging",
      key: "billing-ledger-v3",
      name: "Immutable Billing Ledger v3",
      description: "Double-entry ledger validation in staging.",
      enabled: true,
      rolloutPercentage: 50,
      rules: [
        {
          id: "rule-staging-pro",
          attribute: "plan",
          operator: "in",
          values: ["pro", "enterprise"],
          serve: true,
        },
      ],
      updatedBy: ownerId,
      updatedAt: now,
      createdAt: now,
    },
  ];

  for (const flag of initialFlags) {
    await flagsCollection.updateOne(
      { orgId: flag.orgId, env: flag.env, key: flag.key },
      { $setOnInsert: flag },
      { upsert: true },
    );
  }
}

async function seedApiKeys(orgId: string, ownerId: string): Promise<void> {
  const now = new Date().toISOString();
  const apiKeys = getApiKeysCollection();

  const keys = [
    {
      id: randomUUID(),
      orgId,
      env: "production" as const,
      name: "Production SDK Key (Demo)",
      keyPrefix: "ff_prod_",
      rawKey: "ff_prod_acme_demo_key_2026",
    },
    {
      id: randomUUID(),
      orgId,
      env: "staging" as const,
      name: "Staging SDK Key (Demo)",
      keyPrefix: "ff_stag_",
      rawKey: "ff_stag_acme_demo_key_2026",
    },
  ];

  for (const item of keys) {
    const keyHash = hashApiKey(item.rawKey);
    await apiKeys.updateOne(
      { keyHash },
      {
        $setOnInsert: {
          id: item.id,
          orgId: item.orgId,
          env: item.env,
          name: item.name,
          keyPrefix: item.keyPrefix,
          keyHash,
          previewKey: item.rawKey,
          createdBy: ownerId,
          createdAt: now,
        },
      },
      { upsert: true },
    );
  }
}

async function seedGenesisAuditLog(
  orgId: string,
  ownerId: string,
  ownerEmail: string,
): Promise<void> {
  const auditLogs = getAuditLogCollection();
  const existingCount = await auditLogs.countDocuments({ orgId });
  if (existingCount > 0) {
    return;
  }

  const t1 = new Date(Date.now() - 1000 * 60 * 15).toISOString();
  const diff1 = { enabled: true, rolloutPercentage: 25 };
  const hash1 = computeAuditHash({
    previousHash: GENESIS_HASH,
    orgId,
    env: "production",
    actorId: ownerId,
    action: "flag.created",
    resourceKey: "ai-checkout-v2",
    diff: diff1,
    timestamp: t1,
  });

  const t2 = new Date(Date.now() - 1000 * 60 * 5).toISOString();
  const diff2 = { enabled: true, rolloutPercentage: 10 };
  const hash2 = computeAuditHash({
    previousHash: hash1,
    orgId,
    env: "production",
    actorId: ownerId,
    action: "flag.toggled",
    resourceKey: "edge-canary-routing",
    diff: diff2,
    timestamp: t2,
  });

  await auditLogs.insertMany([
    {
      id: randomUUID(),
      orgId,
      env: "production",
      actorId: ownerId,
      actorEmail: ownerEmail,
      actorRole: "owner",
      action: "flag.created",
      resourceKey: "ai-checkout-v2",
      diff: diff1,
      timestamp: t1,
      previousHash: GENESIS_HASH,
      hash: hash1,
    },
    {
      id: randomUUID(),
      orgId,
      env: "production",
      actorId: ownerId,
      actorEmail: ownerEmail,
      actorRole: "owner",
      action: "flag.toggled",
      resourceKey: "edge-canary-routing",
      diff: diff2,
      timestamp: t2,
      previousHash: hash1,
      hash: hash2,
    },
  ]);
}

export async function seedDatabase(): Promise<{ orgId: string }> {
  await ensureDbIndexes();

  const specs = getSeedUsers();
  const seededUsers: Array<{ id: string; spec: SeedUserSpec }> = [];

  for (const spec of specs) {
    const id = await ensureUserExists(spec);
    seededUsers.push({ id, spec });
  }

  const orgId = await ensureAcmeOrganization(seededUsers);
  const owner = seededUsers.find((entry) => entry.spec.role === "owner");
  if (!owner) {
    throw new Error("Owner seed user missing");
  }

  await seedFlags(orgId, owner.id);
  await seedApiKeys(orgId, owner.id);
  await seedGenesisAuditLog(orgId, owner.id, owner.spec.email);

  return { orgId };
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith("seed.ts");

if (isDirectExecution) {
  seedDatabase()
    .then(async (result) => {
      console.log(`Seeded FlagForge Acme Corp workspace (orgId=${result.orgId})`);
      await getMongoClient().close();
      process.exit(0);
    })
    .catch(async (error: unknown) => {
      console.error("Failed to seed database:", error);
      await getMongoClient()
        .close()
        .catch(() => undefined);
      process.exit(1);
    });
}
