# FlagForge — Multi-Tenant Feature Flag & Progressive Rollout Platform

A production-grade, multi-tenant B2B SaaS feature flag and progressive rollout console built with **Next.js 16** (App Router, Turbopack, `cacheComponents`), **React 19**, **Better Auth** (Google/GitHub OAuth, `organization` plugin, 1-Click Demo Sandbox), **official MongoDB Node driver** (zero Mongoose), and a **strictly functional TypeScript architecture** (zero ES6 classes, zero `any`).

---

## Tech Stack

- **Framework:** Next.js 16 (`cacheComponents: true`, `proxy.ts`, Parallel & Intercepting Routes, React 19 `useOptimistic`)
- **Auth & Multi-Tenancy:** Better Auth (`better-auth/adapters/mongodb`, `organization` plugin with `owner` / `developer` / `viewer` RBAC, `nextCookies`, Google & GitHub OAuth + 1-Click Demo Sandbox)
- **Database & Validation:** Official `mongodb` Node driver + `zod` (strictly functional repository layer)
- **Caching:** `'use cache'`, `cacheTag()`, `updateTag()`, plus pluggable functional `cacheHandlers` (in-memory/disk default + optional Redis via `REDIS_URL`)
- **UI:** Tailwind CSS v4, `shadcn/ui` (Radix UI), `lucide-react`, `sonner`
- **Tooling & Testing:** `pnpm`, Biome, Vitest, Playwright

---

## Architecture Deep Dive

### 1. Why RBAC Lives in the Data Access Layer (`src/server/dal/`) Rather Than `src/proxy.ts`

`src/proxy.ts` runs exclusively as an **optimistic UX routing gate**. It inspects only cookie existence (`getSessionCookie` from `better-auth/cookies`) to quickly bounce unauthenticated visitors from `/[orgSlug]/*` to `/login` without paying a database round-trip on every edge request.

Treating `proxy.ts` as an authorization boundary is a critical security anti-pattern:
- A request can carry a forged, expired, or revoked session cookie.
- A direct Server Action POST or Route Handler invocation can bypass navigation paths.
- Tenant membership and environment permissions (`owner` vs `developer` vs `viewer`) can change at any time in MongoDB.

Therefore, **the true security boundary lives in `src/server/dal/authz.ts` (`requireOrgAccess`)**:
- Every Server Component, Server Action, and protected Route Handler calls `requireOrgAccess({ orgSlug, minimumRole, env, mutationAction })` before touching any tenant record.
- `requireOrgAccess` validates the live Better Auth session (`auth.api.getSession`), resolves the tenant by `slug`, verifies active organization membership, and enforces role & environment rules (`owner`: full access; `developer`: `staging` mutations only, blocked from `production`; `viewer`: read-only).
- Whenever a `viewer` or `developer` attempts an unauthorized mutation, the DAL rejects cleanly with a typed `DalResult` (`FORBIDDEN`) and automatically appends an `authz.denied` entry to the hash-chained Audit Log.

---

### 2. Tamper-Evident SHA-256 Hash-Chained Audit Log

The Audit Log repository ([`src/server/dal/audit-log.ts`](src/server/dal/audit-log.ts)) is strictly **append-only**: it exports `appendAuditEntry()`, `getAuditEntries()`, and `verifyAuditChain()`, with **no update or delete functions**.

Each entry computes a cryptographic link over the prior entry's hash (starting from `"GENESIS"`):

```text
hash = SHA256(previousHash + orgId + env + actorId + action + resourceKey + JSON.stringify(diff) + timestamp)
```

- **Why this guarantees tamper evidence:** Modifying any historical field (`diff`, `action`, `actorId`, `timestamp`), deleting an intermediate record, or reordering entries breaks either the record's own `hash` or the next entry's `previousHash` pointer.
- **On-Demand Verification:** `verifyAuditChain(orgId)` replays the entire chronological chain (`GENESIS -> head`) on the server, surfacing a live **"Chain Integrity: Verified (SHA-256)"** badge (or pinpointing the exact `brokenAtEntryId` if tampered) in `/[orgSlug]/[env]/audit`.

---

### 3. Portable Caching: Single-Node/Vercel vs. Shared Redis `cacheHandlers`

Flag reads are wrapped in Next.js 16 `'use cache'` functions (`getCachedFlagsByOrgEnv`) tagged with `cacheTag(\`flags:\${orgId}:\${env}\`)`. Flag mutations call `updateTag(\`flags:\${orgId}:\${env}\`)` inside Server Actions for immediate read-your-own-writes consistency across both the dashboard and the public `GET /api/v1/evaluate` SDK endpoint.

To stay portable across deployment topologies without changing application code, [`next.config.ts`](next.config.ts) registers a functional, zero-class `cacheHandlers` implementation ([`src/server/cache/shared-cache-handler.ts`](src/server/cache/shared-cache-handler.ts)):

| Deployment Topology | Configuration | Behavior |
| :--- | :--- | :--- |
| **Single-Node / Vercel** | `REDIS_URL` unset | Uses bounded in-memory `Map` + filesystem JSON persistence (`.next/cache/flagforge-cache/`) for zero-dependency sub-millisecond reads. |
| **Multi-Instance AWS ECS / Docker** | `REDIS_URL` set | Stores serialized cache payloads (`flagforge:entry:*`) and tag invalidation timestamps (`flagforge:tag:*`) in Redis so `updateTag()` on Node A immediately invalidates stale flag states across Nodes B, C, and D. |

---

## Getting Started

### 1. Environment Configuration

Copy `.env.example` to `.env.local` and paste your MongoDB connection string (`MONGODB_URI`):

```bash
cp .env.example .env.local
```

Generate a `BETTER_AUTH_SECRET` if deploying outside local dev:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

### 2. Install, Seed & Run

```bash
pnpm install
pnpm db:seed
pnpm dev
```

Visit [http://localhost:3000/login](http://localhost:3000/login) and use either:
- **1-Click Demo Sandbox:** **Login as Production Owner (`owner`)** or **Login as Read-Only Auditor (`viewer`)**
- **Google / GitHub OAuth** (when `GOOGLE_CLIENT_*` / `GITHUB_CLIENT_*` are set)

### 3. Public SDK Evaluation API

```bash
curl -H "x-api-key: ff_prod_acme_demo_key_2026" \
  "http://localhost:3000/api/v1/evaluate?userId=user-1042&country=US&plan=enterprise"
```

---

## Quality & Testing Commands

```bash
pnpm typecheck     # TypeScript strict check (tsc --noEmit)
pnpm lint          # Biome lint & formatting check
pnpm test          # Vitest unit tests (SHA-256 chain tamper detection + FNV-1a evaluator)
pnpm test:e2e      # Playwright E2E tests (requires MongoDB + pnpm db:seed)
pnpm build         # Production Next.js 16 build
```
