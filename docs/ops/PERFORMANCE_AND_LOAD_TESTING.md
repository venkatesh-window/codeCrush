# Performance Optimization & Load Testing Report

## 1. Frontend Performance Optimizations Implemented

- **Route-Based Lazy Code Splitting (`apps/web/src/App.tsx`)**: All secondary player routes (`/map`, `/profile`, `/settings`, `/leaderboards`, `/competitions/*`, `/tournaments/*`, `/friends/*`, `/notifications`, `/rewards`, `/achievements`, `/activity`), recovery/legal pages, and all `/admin/*` views load lazily via `React.lazy` + `Suspense`.
- **Vite Vendor Chunking (`apps/web/vite.config.ts`)**: Split `react`+`react-dom`+`react-router` (`vendor-react`), `@tanstack/react-query` (`vendor-query`), `framer-motion` (`vendor-motion`), and `lucide-react` (`vendor-icons`) into immutable cacheable chunks, eliminating Vite's >500 kB chunk size warning:
  - **Before**: single `index-*.js` entry bundle `998.20 kB` (`264.29 kB` gzip).
  - **After**: main `index-*.js` entry bundle `274.74 kB` (`74.58 kB` gzip) (**~72.5% reduction**); per-route feature chunks measure `2.65 kB` to `46.39 kB`.
- **TanStack Query Caching**: Configured `staleTime: 30_000` and `gcTime: 300_000` to prevent redundant API fetches on rapid client route navigation.
- **CloudFront + Nginx Cache Strategy**: Immutable `Cache-Control: public, max-age=31536000, immutable` on `/assets/*` with Brotli/Gzip compression; short `max-age=60, must-revalidate` on `/index.html`.

## 2. Backend & Database Optimizations Implemented

- **PostgreSQL Native `GROUP BY` Leaderboard Aggregation (`LeaderboardsService`)**: Replaced raw transaction/completion memory scans with PostgreSQL `groupBy` (`_sum`, `_count`, `_max`) on `XPTransaction` and `UserProblemCompletion` when running on PostgreSQL (retaining `findMany` fallback for in-memory test stubs), backed by a new covering index `UserProblemCompletion(verificationStatus, userId, solvedAt)`.
- **Distributed Single-Writer Advisory Locks**: Snapshot rebuilds use `pg_advisory_xact_lock(hashtext(snapshotKey))` so multi-instance ECS deployments never race on `deleteMany` + `createMany`.
- **Connection Pooling & Slow Query Telemetry (`PrismaService`)**: Documented `connection_limit` / `pool_timeout` query tuning in environment templates and added `SLOW_QUERY_THRESHOLD_MS` (`200 ms` default) JSON slow-query warnings.

## 3. k6 Load Test Suite & Local Measurement Boundaries

- **k6 Load Suite Authored**: `tests/load/k6-smoke-and-load.js` defines normal ramp (`25` VUs), burst public reads (`20 req/s`), auth refresh/register/login, map, level details, leaderboards, friend search, competitions, notifications, rate-limit resilience, and SLA thresholds (`read p95 < 500 ms`, `write p95 < 1000 ms`, `5xx == 0`).
- **Execution Environment Status**: `k6` CLI is **NOT installed** on this Windows build workstation, and live RDS PostgreSQL is offline (`P1000`), so staging `k6` runs have **not yet been executed**. Run against staging once provisioned:
  ```bash
  K6_API_BASE_URL=https://api-staging.codecrush.example k6 run tests/load/k6-smoke-and-load.js
  ```
- **Local Loopback Node Concurrency Benchmark (Compiled JS, Stubbed Prisma/Mongo)**: Measured during final verification directly against compiled `apps/api/dist/app.module.js` over loopback TCP (`127.0.0.1`) and documented honestly as stubbed-DB Node framework overhead (excluding real PostgreSQL query time and external Codeforces HTTP network latency).
