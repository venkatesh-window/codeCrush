# CodeCrush Production Architecture (AWS Reference Design)

## 1. End-to-End Architecture Diagram

```mermaid
flowchart TB
  User["Player / Admin Browser"]
  Ext["CodeCrush Chrome Extension (MV3)"]
  DNS["Amazon Route 53 + ACM TLS"]
  CF["Amazon CloudFront (HTTPS + Brotli/Gzip + Security Headers + SPA Fallback)"]
  S3Web["Amazon S3 (Static React + Vite Assets via OAC)"]
  WAF["AWS WAFv2 (Optional Production Toggle)"]
  ALB["Application Load Balancer (HTTPS TLS 1.3 / HTTP->HTTPS Redirect)"]

  subgraph VPC["Amazon VPC (Private App + Private DB Subnets)"]
    ECS_API["ECS Fargate API Service (node dist/main.js, non-root)"]
    ECS_WORKER["ECS Fargate Worker Service (desired=1, node dist/worker.js)"]
    ECS_MIGRATOR["One-Shot ECS Migrator Task (prisma migrate deploy + idempotent seed)"]
    RDS[("Amazon RDS PostgreSQL 18 (Private Subnet, SSL Forced, PITR)")]
    S3Assets["Amazon S3 Assets Bucket (Private, SSE-AES256, avatars/)"]
    SM["AWS Secrets Manager (DATABASE_URL, JWT Secrets)"]
    SES["Amazon SESv2 (Transactional Email)"]
  end

  CW["Amazon CloudWatch (JSON Logs, 4 Dashboards, Alarms, SNS, Budgets)"]
  CF_API["Codeforces Official Public API (codeforces.com/api)"]

  User -->|HTTPS| DNS
  DNS --> CF
  CF -->|OAC| S3Web
  User -->|API HTTPS + Cookies| ALB
  Ext -->|HTTPS Bearer JWT Only| ALB
  WAF --- ALB
  ALB --> ECS_API
  ECS_API -->|Private VPC + TLS| RDS
  ECS_WORKER -->|Private VPC + Advisory Locks| RDS
  ECS_MIGRATOR -->|Private VPC + TLS| RDS
  ECS_API -->|Put/Get/Delete| S3Assets
  ECS_API -->|Read Secrets| SM
  ECS_WORKER -->|Read Secrets| SM
  ECS_API -->|Send Email| SES
  ECS_API -->|Rate-limited Fetch| CF_API
  ECS_WORKER -->|Bounded Contest Sync| CF_API
  ECS_API --> CW
  ECS_WORKER --> CW
  RDS --> CW
```

## 2. Background Worker Justification & Distributed Locking

CodeCrush executes background tasks (`WorkerJobsService` in `apps/api/src/worker/worker-jobs.service.ts`) inside a dedicated ECS Fargate task running the compiled worker entrypoint (`node dist/worker.js`, `PROCESS_ROLE=worker`):

1. **Leaderboard Snapshot Refresh**: Warms stale or dirty `LeaderboardMeta` snapshots asynchronously using PostgreSQL `GROUP BY` aggregations.
2. **Competition Lifecycle**: Dispatches `COMPETITION_STARTING_SOON` notifications idempotently via `dedupeKey`, and auto-finalizes ended competitions (`finalizedAt`, ledger rewards, `COMPETITION_COMPLETED` notifications).
3. **Bounded Codeforces Live Contest Sync**: Periodically polls active contest participants within Codeforces rate limits.
4. **Session & Token Sweep**: Expires stale `ACTIVE` `ChallengeLaunch` records and prunes expired `AccountActionToken`, `ExtensionPairingCode`, and long-expired `UserSession` records.

**Why PostgreSQL Advisory Locks instead of Redis/SQS today**:

- All jobs operate against PostgreSQL tables already transactional in RDS and run cleanly under `pg_try_advisory_lock(hashtext(lockKey))` (`PrismaService.tryWithAdvisoryLock`), avoiding redundant managed Redis/SQS monthly cost and failure domains during launch.
- **When Amazon SQS becomes justified**: When concurrent live Codeforces contest participants exceed ~500 active coders requiring parallelized decoupled sync fan-out with per-user retry dead-letter queues.

## 3. Domain, HTTPS & Cookie Strategy

- **Frontend hostname**: `codecrush.example` (`APP_PUBLIC_URL`), served by CloudFront with HSTS (`max-age=31536000; includeSubDomains; preload`), strict CSP, `X-Frame-Options: DENY`, and `403/404 -> /index.html` SPA routing.
- **API hostname**: `api.codecrush.example` (`API_PUBLIC_URL`), fronted by ALB HTTPS TLS 1.3 with HTTP `80 -> 443` 301 redirect and `TRUST_PROXY=true` so Express/Throttler rate limiting inspects client `X-Forwarded-For` IPs rather than the ALB private IP.
- **Cookies**: `cc_refresh_token` uses `HttpOnly`, `Secure`, `Path=/api/v1/auth`, configurable `COOKIE_DOMAIN=.codecrush.example`, and `COOKIE_SAME_SITE=lax` (same-site apex + `api.` subdomain). If staging runs temporarily on cross-site `*.cloudfront.net` -> `*.elb.amazonaws.com` HTTPS, `COOKIE_SAME_SITE=none` is required and supported cleanly by `EnvSchema` in `NODE_ENV=production`.
- **Chrome Extension CORS**: Browser cookies are blocked on extension endpoints (`credentials: false`); extension routes accept Bearer extension JWTs and restrict origins via `CHROME_EXTENSION_ALLOWED_IDS` once published.
