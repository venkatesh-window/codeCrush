# PostgreSQL Migration & Admin Bootstrap Runbook

## 1. Local PostgreSQL `P1000` Diagnosis & Resolution

- **Observed Symptom**: Running `pnpm --filter @codecrush/api exec prisma migrate status` against `localhost:5432/codecrush` fails with `Prisma Error P1000: Authentication failed against database server, the provided database credentials for postgres are not valid.`
- **Root Cause**: PostgreSQL 18 (`postgresql-x64-18`) is running on `localhost:5432`, while `apps/api/.env` contains template/mismatch credentials that do not match the configured database password in local PostgreSQL.
- **Clean Local Resolution (choose one)**:
  1. **Using Local Docker Compose PostgreSQL** (isolated dev database, recommended when Docker is installed):
     ```powershell
     docker compose up -d postgres
     # Set DATABASE_URL in apps/api/.env to:
     # postgresql://postgres:codecrush_local_dev@localhost:5432/codecrush?schema=public&connection_limit=10
     pnpm --filter @codecrush/api exec prisma migrate deploy
     pnpm db:seed
     ```
  2. **Using Existing Windows PostgreSQL 18 Service** (operator enters their own local `postgres` password):
     ```powershell
     # Update DATABASE_URL in apps/api/.env with your actual local postgres password (never commit .env), then:
     psql -U postgres -c "CREATE DATABASE codecrush;"
     pnpm --filter @codecrush/api exec prisma migrate status
     pnpm --filter @codecrush/api exec prisma migrate deploy
     pnpm db:seed
     ```

## 2. Full Chronological Migration Audit (Phases 1–8)

| #   | Migration Directory                           | Scope                                                                                                                                                                                   | Destructive SQL Check                                                                                                                               |
| --- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `20261128000000_init`                         | `User`, `World`, `Level`, `Problem`, `UserLevelProgress`, `UserProblemCompletion`                                                                                                       | NONE                                                                                                                                                |
| 2   | `20261129000000_phase2_auth_sessions`         | `UserSession`, auth/profile columns on `User`                                                                                                                                           | NONE                                                                                                                                                |
| 3   | `20261129120000_phase3_problems_admin`        | Normalized `Topic`, `LevelRevision`, `LevelRevisionProblem`, `ProblemImportBatch`, `AdminAuditLog`                                                                                      | Intentional Phase 3 schema refactor (`Problem` drops embedded `levelId`/`orderIndex`/`topicTags` after moving identity columns via `RENAME COLUMN`) |
| 4   | `20261129150000_phase4_platform_accounts`     | `PlatformAccount`, `CodeforcesProfileCache`, `PlatformApiRateLimiter`                                                                                                                   | NONE                                                                                                                                                |
| 5   | `20261129180000_phase5_submissions_extension` | `ChallengeLaunch`, `ExtensionPairingCode`, `ExtensionSession`, completion verification metadata                                                                                         | NONE                                                                                                                                                |
| 6   | `20261130000000_phase6_gamification_engine`   | `GamificationConfig`, `XPTransaction`, `UserStreak`, `DailyActivity`, `Achievement`, `UserAchievement`, `RewardNotification`, `ProgressionDiscrepancy`                                  | NONE                                                                                                                                                |
| 7   | `20261130010000_phase7_social_competitive`    | `FriendRequest`, `Friendship`, `UserBlock`, `SocialActivityEvent`, `SocialModerationReport`, `LeaderboardMeta`, `LeaderboardSnapshot`, `Tournament`, `Competition*`, `UserNotification` | NONE                                                                                                                                                |
| 8   | `20261201000000_phase8_production_hardening`  | `AccountActionToken`, `User` (`emailVerifiedAt`, `pendingEmail`, `avatarStorageKey`, `deletedAt`, `deletionRequestedAt`), `UserSession` metadata, completion aggregation index          | NONE                                                                                                                                                |

## 3. Production Migration & Seed Rules

- **NEVER** run `prisma migrate reset` or `prisma db push --force-reset` against staging or production databases.
- Always take an RDS snapshot before applying schema changes in production.
- Execute **only** `prisma migrate deploy` through the controlled single-shot ECS `migrator` task before rolling out new ECS `api`/`worker` tasks.
- Always run production seed with `SEED_INCLUDE_DEMO=false` so worlds, 100 level shells, baseline topics, gamification config, leaderboard metadata, and achievements upsert idempotently without adding or overwriting demo sandbox records, fake player accounts, or fake completions.
- The 600 production coding problem assignments (100 levels × 6 problems) must be imported and published solely by an authenticated `ADMIN` via the Admin Bulk Import & Level Builder workflow using the curated production catalog.

## 4. Operator-Controlled Initial Admin Bootstrap

- Public registration (`/api/v1/auth/register`) always creates `USER` accounts; there is **no** HTTP endpoint to create an `ADMIN`.
- Refuses known weak/placeholder passwords and emits an immutable `ADMIN_BOOTSTRAPPED` row in `AdminAuditLog`.

### Windows PowerShell (Development / ECS Tunnel)

```powershell
$pw = Read-Host -Prompt "Enter strong initial admin password" -AsSecureString
$plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($pw))
$plain | pnpm --filter @codecrush/api exec tsx src/scripts/bootstrap-admin.ts --email="admin@codecrush.example" --username="codecrush_ops" --password-stdin
Remove-Variable plain, pw
```

### Linux / macOS Shell (Production Container / One-Off ECS Task)

```bash
read -r -s -p "Enter strong initial admin password: " ADMIN_PW
echo
printf '%s\n' "$ADMIN_PW" | node dist/scripts/bootstrap-admin.js \
  --email="admin@codecrush.example" \
  --username="codecrush_ops" \
  --password-stdin
unset ADMIN_PW
```

To promote an existing registered user explicitly:

```bash
node dist/scripts/bootstrap-admin.js --email="existing@codecrush.example" --confirm-promote
```
