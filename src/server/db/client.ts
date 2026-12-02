import { type Collection, type Db, type Document, MongoClient } from "mongodb";
import type { AuditEntry } from "@/shared/schemas/audit";
import type { FeatureFlag } from "@/shared/schemas/flag";

export type ApiKeyDocument = {
  id: string;
  orgId: string;
  env: "production" | "staging";
  name: string;
  keyPrefix: string;
  keyHash: string;
  previewKey?: string;
  createdBy: string;
  createdAt: string;
};

export type FlagDocument = FeatureFlag;
export type AuditLogDocument = AuditEntry;

type MongoGlobalState = {
  client?: MongoClient;
  indexesEnsured?: boolean;
};

const GLOBAL_MONGO_KEY = Symbol.for("flagforge.mongodb.state");

function getGlobalMongoState(): MongoGlobalState {
  const globalRecord = globalThis as Record<symbol, MongoGlobalState | undefined>;
  const existing = globalRecord[GLOBAL_MONGO_KEY];
  if (existing) {
    return existing;
  }
  const initial: MongoGlobalState = {};
  globalRecord[GLOBAL_MONGO_KEY] = initial;
  return initial;
}

export function getMongoUri(): string {
  return process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/feature-flag";
}

export function getMongoDbName(): string {
  return process.env.MONGODB_DB_NAME ?? "feature-flag";
}

export function getMongoClient(): MongoClient {
  const state = getGlobalMongoState();
  if (!state.client) {
    state.client = new MongoClient(getMongoUri(), {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    });
  }
  return state.client;
}

export function getDb(): Db {
  return getMongoClient().db(getMongoDbName());
}

export function getFlagsCollection(): Collection<FlagDocument & Document> {
  return getDb().collection<FlagDocument & Document>("feature_flags");
}

export function getAuditLogCollection(): Collection<AuditLogDocument & Document> {
  return getDb().collection<AuditLogDocument & Document>("audit_logs");
}

export function getApiKeysCollection(): Collection<ApiKeyDocument & Document> {
  return getDb().collection<ApiKeyDocument & Document>("api_keys");
}

export async function ensureDbIndexes(): Promise<void> {
  const state = getGlobalMongoState();
  if (state.indexesEnsured) {
    return;
  }

  const flags = getFlagsCollection();
  const auditLogs = getAuditLogCollection();
  const apiKeys = getApiKeysCollection();

  await Promise.all([
    flags.createIndex({ orgId: 1, env: 1, key: 1 }, { unique: true }),
    flags.createIndex({ orgId: 1, env: 1, updatedAt: -1 }),
    auditLogs.createIndex({ orgId: 1, timestamp: 1, _id: 1 }),
    auditLogs.createIndex({ orgId: 1, env: 1, timestamp: -1 }),
    apiKeys.createIndex({ keyHash: 1 }, { unique: true }),
    apiKeys.createIndex({ orgId: 1, env: 1 }),
  ]);

  state.indexesEnsured = true;
}
