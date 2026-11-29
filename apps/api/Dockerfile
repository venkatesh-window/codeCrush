# syntax=docker/dockerfile:1.7

FROM node:22.15.0-alpine AS base
RUN apk add --no-cache openssl tini libc6-compat
RUN npm install -g pnpm@12.23.0
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/config/package.json ./packages/config/package.json
COPY packages/shared/package.json ./packages/shared/package.json
COPY packages/ui/package.json ./packages/ui/package.json
COPY apps/api/package.json ./apps/api/package.json
RUN pnpm install --frozen-lockfile --filter @codecrush/api...

FROM deps AS builder
COPY packages/config ./packages/config
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

RUN pnpm --filter @codecrush/shared build
RUN pnpm --filter @codecrush/api exec prisma generate
RUN pnpm --filter @codecrush/api build
# Compile seed script cleanly to JS so migrator runs without tsx/devDependencies
RUN ./node_modules/.bin/tsc apps/api/prisma/seed.ts \
  --outDir apps/api/dist-prisma \
  --module commonjs \
  --moduleResolution node \
  --target es2022 \
  --esModuleInterop \
  --skipLibCheck
RUN pnpm --filter @codecrush/api --legacy deploy --prod /prod/api
# Ensure Prisma Client runtime & compiled outputs exist inside deployed directory
RUN cp -r apps/api/dist /prod/api/dist \
  && cp -r apps/api/dist-prisma /prod/api/dist-prisma \
  && cp -r apps/api/prisma /prod/api/prisma \
  && cp -r node_modules/.pnpm/@prisma+client* /prod/api/node_modules/.pnpm/ 2>/dev/null || true

FROM node:22.15.0-alpine AS runner
RUN apk add --no-cache openssl tini libc6-compat
ENV NODE_ENV=production
WORKDIR /app

COPY --from=builder --chown=node:node /prod/api ./
RUN mkdir -p /app/uploads/avatars && chown -R node:node /app/uploads

USER node
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "const p=process.env.API_PORT||3001;fetch('http://127.0.0.1:'+p+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]

# Dedicated migrator image target containing Prisma CLI for controlled one-shot migrations
FROM builder AS migrator
WORKDIR /app/apps/api
USER node
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["sh", "-c", "npx prisma migrate deploy && SEED_INCLUDE_DEMO=${SEED_INCLUDE_DEMO:-false} node dist-prisma/seed.js"]
