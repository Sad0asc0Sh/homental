# syntax=docker/dockerfile:1

FROM node:24.23.0-alpine AS deps
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/customer/package.json ./apps/customer/package.json
COPY apps/partners/package.json ./apps/partners/package.json
COPY packages/shared/package.json ./packages/shared/package.json
COPY packages/ui/package.json ./packages/ui/package.json
COPY packages/api-client/package.json ./packages/api-client/package.json
COPY packages/device-bridge/package.json ./packages/device-bridge/package.json
COPY apps/api/prisma ./apps/api/prisma
COPY apps/api/scripts ./apps/api/scripts
RUN npm ci --workspace=apps/api --no-audit --no-fund \
  && ./node_modules/.bin/prisma generate --schema=apps/api/prisma/schema.prisma

FROM deps AS builder
COPY apps/api/tsconfig.json apps/api/tsconfig.build.json apps/api/nest-cli.json ./apps/api/
COPY apps/api/src ./apps/api/src
RUN npm run build --workspace=apps/api

FROM node:24.23.0-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/customer/package.json ./apps/customer/package.json
COPY apps/partners/package.json ./apps/partners/package.json
COPY packages/shared/package.json ./packages/shared/package.json
COPY packages/ui/package.json ./packages/ui/package.json
COPY packages/api-client/package.json ./packages/api-client/package.json
COPY packages/device-bridge/package.json ./packages/device-bridge/package.json
RUN npm ci --omit=dev --omit=optional --workspace=apps/api --ignore-scripts --no-audit --no-fund
COPY --from=deps /app/node_modules/.prisma ./node_modules/.prisma

FROM node:24.23.0-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S homental && adduser -S homental -G homental

COPY --from=prod-deps --chown=homental:homental /app/node_modules ./node_modules
COPY --from=builder --chown=homental:homental /app/apps/api/dist ./apps/api/dist

WORKDIR /app/apps/api
USER homental
EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=25s --retries=4 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/main.js"]
