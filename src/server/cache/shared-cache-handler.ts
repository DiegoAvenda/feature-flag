import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CacheEntry, CacheHandler } from "next/cache";
import { createClient } from "redis";

type SerializedCacheRecord = {
  payloadBase64: string;
  tags: string[];
  stale: number;
  timestamp: number;
  expire: number;
  revalidate: number;
};

type MemoryCacheRecord = {
  bytes: Uint8Array;
  tags: string[];
  stale: number;
  timestamp: number;
  expire: number;
  revalidate: number;
};

type RedisClientLike = {
  isReady: boolean;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, options?: { EX?: number }): Promise<unknown>;
};

const DISK_CACHE_DIR = path.join(process.cwd(), ".next", "cache", "flagforge-cache");
const MAX_MEMORY_ENTRIES = 500;

function streamFromBytes(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

async function streamToBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

function encodeDiskKey(cacheKey: string): string {
  return Buffer.from(cacheKey).toString("base64url").slice(0, 180);
}

function nowMs(): number {
  return Math.round(performance.timeOrigin + performance.now());
}

/**
 * Functional, zero-class Next.js 16 CacheHandler.
 * - Uses in-memory LRU map + filesystem persistence by default (single-node / Vercel).
 * - Automatically coordinates across instances via Redis when REDIS_URL is configured (AWS ECS / Docker).
 */
export function createSharedCacheHandler(): CacheHandler {
  const memoryEntries = new Map<string, MemoryCacheRecord>();
  const localTagExpirations = new Map<string, number>();
  const pendingSets = new Map<string, Promise<void>>();

  let redisClient: RedisClientLike | null = null;
  let redisConnectPromise: Promise<RedisClientLike | null> | null = null;

  async function getRedisClient(): Promise<RedisClientLike | null> {
    const redisUrl = process.env.REDIS_URL?.trim();
    if (!redisUrl) {
      return null;
    }

    if (redisClient?.isReady) {
      return redisClient;
    }

    if (!redisConnectPromise) {
      redisConnectPromise = (async () => {
        try {
          const client = createClient({
            url: redisUrl,
            socket: {
              connectTimeout: 2000,
              reconnectStrategy: false,
            },
          });
          client.on("error", () => {
            // Silently fall back to local memory/disk store if Redis is momentarily unavailable.
          });
          await client.connect();
          redisClient = client;
          return client;
        } catch {
          redisConnectPromise = null;
          return null;
        }
      })();
    }

    return redisConnectPromise;
  }

  function evictOldestIfNeeded(): void {
    if (memoryEntries.size < MAX_MEMORY_ENTRIES) {
      return;
    }
    const oldestKey = memoryEntries.keys().next().value;
    if (oldestKey) {
      memoryEntries.delete(oldestKey);
    }
  }

  async function readDiskRecord(cacheKey: string): Promise<MemoryCacheRecord | null> {
    try {
      const filePath = path.join(DISK_CACHE_DIR, `${encodeDiskKey(cacheKey)}.json`);
      const raw = await readFile(filePath, "utf8");
      const parsed = JSON.parse(raw) as SerializedCacheRecord;
      return {
        bytes: new Uint8Array(Buffer.from(parsed.payloadBase64, "base64")),
        tags: parsed.tags,
        stale: parsed.stale,
        timestamp: parsed.timestamp,
        expire: parsed.expire,
        revalidate: parsed.revalidate,
      };
    } catch {
      return null;
    }
  }

  async function writeDiskRecord(cacheKey: string, record: MemoryCacheRecord): Promise<void> {
    try {
      await mkdir(DISK_CACHE_DIR, { recursive: true });
      const filePath = path.join(DISK_CACHE_DIR, `${encodeDiskKey(cacheKey)}.json`);
      const serialized: SerializedCacheRecord = {
        payloadBase64: Buffer.from(record.bytes).toString("base64"),
        tags: record.tags,
        stale: record.stale,
        timestamp: record.timestamp,
        expire: record.expire,
        revalidate: record.revalidate,
      };
      await writeFile(filePath, JSON.stringify(serialized), "utf8");
    } catch {
      // Read-only filesystems (e.g. certain serverless sandboxes) still retain the in-memory store.
    }
  }

  async function getTagExpirationTimestamp(tag: string): Promise<number> {
    const localTs = localTagExpirations.get(tag) ?? 0;
    const redis = await getRedisClient();
    if (!redis) {
      return localTs;
    }
    try {
      const remoteValue = await redis.get(`flagforge:tag:${tag}`);
      const remoteTs = remoteValue ? Number(remoteValue) : 0;
      const maxTs = Math.max(localTs, Number.isFinite(remoteTs) ? remoteTs : 0);
      if (maxTs > localTs) {
        localTagExpirations.set(tag, maxTs);
      }
      return maxTs;
    } catch {
      return localTs;
    }
  }

  async function areAnyTagsExpired(
    tags: readonly string[],
    entryTimestamp: number,
  ): Promise<boolean> {
    for (const tag of tags) {
      const tagExpiredAt = await getTagExpirationTimestamp(tag);
      if (tagExpiredAt >= entryTimestamp) {
        return true;
      }
    }
    return false;
  }

  return {
    async get(cacheKey: string, softTags: string[]): Promise<CacheEntry | undefined> {
      const pending = pendingSets.get(cacheKey);
      if (pending) {
        await pending;
      }

      let record = memoryEntries.get(cacheKey);

      if (!record) {
        const redis = await getRedisClient();
        if (redis) {
          try {
            const raw = await redis.get(`flagforge:entry:${cacheKey}`);
            if (raw) {
              const parsed = JSON.parse(raw) as SerializedCacheRecord;
              record = {
                bytes: new Uint8Array(Buffer.from(parsed.payloadBase64, "base64")),
                tags: parsed.tags,
                stale: parsed.stale,
                timestamp: parsed.timestamp,
                expire: parsed.expire,
                revalidate: parsed.revalidate,
              };
              evictOldestIfNeeded();
              memoryEntries.set(cacheKey, record);
            }
          } catch {
            // Fall through to disk check.
          }
        }
      }

      if (!record) {
        const diskRecord = await readDiskRecord(cacheKey);
        if (diskRecord) {
          record = diskRecord;
          evictOldestIfNeeded();
          memoryEntries.set(cacheKey, record);
        }
      }

      if (!record) {
        return undefined;
      }

      const allTags = [...record.tags, ...softTags];
      if (await areAnyTagsExpired(allTags, record.timestamp)) {
        memoryEntries.delete(cacheKey);
        return undefined;
      }

      const maxAgeSeconds = process.env.__NEXT_DEV_SERVER
        ? Math.max(record.expire, 300)
        : record.revalidate;

      if (nowMs() > record.timestamp + maxAgeSeconds * 1000) {
        return undefined;
      }

      return {
        value: streamFromBytes(record.bytes),
        tags: record.tags,
        stale: record.stale,
        timestamp: record.timestamp,
        expire: record.expire,
        revalidate: record.revalidate,
      };
    },

    async set(cacheKey: string, pendingEntry: Promise<CacheEntry>): Promise<void> {
      let resolvePending = () => {};
      const pendingPromise = new Promise<void>((resolve) => {
        resolvePending = resolve;
      });
      pendingSets.set(cacheKey, pendingPromise);

      try {
        const entry = await pendingEntry;
        if (!process.env.__NEXT_DEV_SERVER && entry.expire === 0) {
          return;
        }

        const bytes = await streamToBytes(entry.value);
        const record: MemoryCacheRecord = {
          bytes,
          tags: entry.tags,
          stale: entry.stale,
          timestamp: entry.timestamp,
          expire: entry.expire,
          revalidate: entry.revalidate,
        };

        evictOldestIfNeeded();
        memoryEntries.set(cacheKey, record);

        const redis = await getRedisClient();
        if (redis) {
          try {
            const serialized: SerializedCacheRecord = {
              payloadBase64: Buffer.from(bytes).toString("base64"),
              tags: entry.tags,
              stale: entry.stale,
              timestamp: entry.timestamp,
              expire: entry.expire,
              revalidate: entry.revalidate,
            };
            const ttlSeconds = Math.max(60, entry.expire > 0 ? entry.expire : 3600);
            await redis.set(`flagforge:entry:${cacheKey}`, JSON.stringify(serialized), {
              EX: ttlSeconds,
            });
          } catch {
            // Keep local memory/disk cache active if Redis write fails.
          }
        }

        await writeDiskRecord(cacheKey, record);
      } finally {
        resolvePending();
        pendingSets.delete(cacheKey);
      }
    },

    async refreshTags(): Promise<void> {
      // Tag lookups verify against Redis on demand when REDIS_URL is configured.
    },

    async getExpiration(tags: string[]): Promise<number> {
      let maxExpiration = 0;
      for (const tag of tags) {
        const ts = await getTagExpirationTimestamp(tag);
        if (ts > maxExpiration) {
          maxExpiration = ts;
        }
      }
      return maxExpiration;
    },

    async updateTags(tags: string[], durations?: { expire?: number }): Promise<void> {
      const current = nowMs();
      const targetTimestamp =
        durations?.expire !== undefined ? current + durations.expire * 1000 : current;

      for (const tag of tags) {
        localTagExpirations.set(tag, targetTimestamp);
      }

      const redis = await getRedisClient();
      if (redis) {
        try {
          await Promise.all(
            tags.map((tag) =>
              redis.set(`flagforge:tag:${tag}`, String(targetTimestamp), {
                EX: 60 * 60 * 24 * 30,
              }),
            ),
          );
        } catch {
          // Local invalidation remains in effect.
        }
      }
    },
  };
}

const sharedCacheHandler = createSharedCacheHandler();
export default sharedCacheHandler;
