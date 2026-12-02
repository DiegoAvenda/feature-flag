import { randomUUID } from "node:crypto";
import { cacheLife, cacheTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { hashApiKey } from "@/server/dal/audit-hash";
import { getCachedFlagsByOrgEnv, getFlagsCacheTag } from "@/server/dal/flags";
import { ensureDbIndexes, getApiKeysCollection } from "@/server/db/client";
import { evaluateFlags } from "@/shared/evaluator/evaluate-flag";
import type { Environment } from "@/shared/schemas/common";
import { evaluationContextSchema } from "@/shared/schemas/flag";

const seenSnapshotIds = new Set<string>();

function trackCacheStatus(snapshotId: string): "HIT" | "MISS" {
  if (seenSnapshotIds.has(snapshotId)) {
    return "HIT";
  }
  if (seenSnapshotIds.size >= 500) {
    const oldest = seenSnapshotIds.values().next().value;
    if (oldest) {
      seenSnapshotIds.delete(oldest);
    }
  }
  seenSnapshotIds.add(snapshotId);
  return "MISS";
}

async function getCachedEvaluationSnapshot(orgId: string, env: Environment) {
  "use cache";
  cacheTag(getFlagsCacheTag(orgId, env));
  cacheLife("hours");

  const flags = await getCachedFlagsByOrgEnv(orgId, env);
  return {
    snapshotId: randomUUID(),
    cachedAt: new Date().toISOString(),
    flags,
  };
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const startedAt = performance.now();
  const rawApiKey = request.headers.get("x-api-key")?.trim();

  if (!rawApiKey) {
    return NextResponse.json({ error: "Missing x-api-key header." }, { status: 401 });
  }

  await ensureDbIndexes();
  const apiKeyDoc = await getApiKeysCollection().findOne({
    keyHash: hashApiKey(rawApiKey),
  });

  if (!apiKeyDoc) {
    return NextResponse.json({ error: "Invalid x-api-key credential." }, { status: 401 });
  }

  const searchParams = request.nextUrl.searchParams;
  const parsedContext = evaluationContextSchema.safeParse({
    userId: searchParams.get("userId") ?? "anonymous",
    country: searchParams.get("country") ?? undefined,
    plan: searchParams.get("plan") ?? undefined,
    emailDomain: searchParams.get("emailDomain") ?? undefined,
  });

  if (!parsedContext.success) {
    return NextResponse.json(
      {
        error: "Invalid evaluation context parameters.",
        issues: parsedContext.error.issues,
      },
      { status: 400 },
    );
  }

  const snapshot = await getCachedEvaluationSnapshot(apiKeyDoc.orgId, apiKeyDoc.env);
  const cacheStatus = trackCacheStatus(snapshot.snapshotId);
  const requestedFlagKey = searchParams.get("flagKey")?.trim();

  const targetFlags = requestedFlagKey
    ? snapshot.flags.filter((flag) => flag.key === requestedFlagKey)
    : snapshot.flags;

  const evaluations = evaluateFlags(targetFlags, parsedContext.data);
  const flagsMap: Record<string, boolean> = {};
  for (const item of evaluations) {
    flagsMap[item.key] = item.value;
  }

  const latencyMs = Number((performance.now() - startedAt).toFixed(2));

  return NextResponse.json(
    {
      orgId: apiKeyDoc.orgId,
      env: apiKeyDoc.env,
      context: parsedContext.data,
      cache: {
        status: cacheStatus,
        tag: getFlagsCacheTag(apiKeyDoc.orgId, apiKeyDoc.env),
        cachedAt: snapshot.cachedAt,
        latencyMs,
      },
      flags: flagsMap,
      evaluations,
    },
    {
      status: 200,
      headers: {
        "X-FlagForge-Cache": cacheStatus,
        "Cache-Control": "no-store",
      },
    },
  );
}
