FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.22.0 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY apps/api/package.json ./apps/api/package.json

RUN pnpm install --frozen-lockfile --filter @mibosync/shared... --filter @mibosync/api...

COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

RUN pnpm --filter @mibosync/shared build
RUN pnpm --filter @mibosync/api prisma:generate
RUN pnpm --filter @mibosync/api build

FROM base AS runner
ENV NODE_ENV=production
ENV USE_PRISMA=true
ENV PORT=4000
WORKDIR /app

COPY --from=builder /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared ./packages/shared
COPY --from=builder /app/apps/api ./apps/api

EXPOSE 4000
CMD ["sh", "-c", "pnpm --filter @mibosync/api prisma:migrate && node apps/api/dist/server.js"]
