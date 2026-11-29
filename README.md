# CodeCrush (Phase 1 Foundation)

A Candy Crush-style gamified competitive programming platform where learners progress through 100 levels across 5 themed coding worlds, each containing 6 curated problems from LeetCode and Codeforces.

## Monorepo Architecture

```text
apps/
  web/         React 19 + Vite + Tailwind CSS + Framer Motion + TanStack Query + Zustand
  api/         NestJS + Prisma ORM + PostgreSQL (versioned /api/v1 endpoints)
  extension/   Chrome Extension Manifest V3 + TypeScript + Vite (Phase 1 stub)

packages/
  shared/      Domain types, enums, Zod schemas, 100-level catalog & pure progression engine
  ui/          Design tokens (tokens.css) and reusable shadcn-style UI primitives
  config/      Shared TypeScript strict configs and ESLint flat configs
```

## Phase 1 Scope

- Complete monorepo setup (`pnpm` workspaces + Turborepo)
- Interactive 100-level Candy Crush-style saga map with 5 themed worlds:
  1. Beginner Valley (Levels 1-20)
  2. Array Mountains (Levels 21-40)
  3. String Forest (Levels 41-60)
  4. Graph Kingdom (Levels 61-80)
  5. Dynamic Programming Castle (Levels 81-100)
- Distinct level node states (`LOCKED`, `UNLOCKED`, `IN_PROGRESS`, `COMPLETED`, `CURRENT`)
- Level details modal with 6 mock coding problem slots per level
- Isolated Phase 1 local demo progression (`Levels 1-5` completed, `Level 6` unlocked & current, `Levels 7-100` locked)
- NestJS backend with Prisma schema, PostgreSQL health check (`/api/v1/health`), and 5-world / 100-level / 600-problem seed script
- Manifest V3 Chrome extension foundation (submission tracking deferred to Phase 2)

## Setup & Commands

1. Install dependencies:
   ```bash
   pnpm install
   ```
2. Configure environment variables:
   - Copy `apps/api/.env.example` to `apps/api/.env` and update `DATABASE_URL` with your PostgreSQL credentials.
   - Copy `apps/web/.env.example` to `apps/web/.env`.
3. Generate Prisma Client, push schema, and seed PostgreSQL:
   ```bash
   pnpm db:generate
   pnpm db:push
   pnpm db:seed
   ```
4. Start development servers:
   ```bash
   pnpm dev:api   # http://localhost:3001/api/v1/health
   pnpm dev:web   # http://localhost:5173
   ```
5. Build & verify all packages:
   ```bash
   pnpm build
   pnpm typecheck
   pnpm lint
   pnpm test
   ```
