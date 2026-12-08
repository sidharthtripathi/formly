FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS dependencies
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/server/package.json apps/server/
COPY packages/shared/package.json packages/shared/
RUN npm ci

FROM dependencies AS migrate
COPY apps/web/prisma apps/web/prisma
CMD ["./node_modules/.bin/prisma", "migrate", "deploy", "--schema", "apps/web/prisma/schema.prisma"]

FROM dependencies AS builder
COPY . .
RUN ./node_modules/.bin/prisma generate --schema apps/web/prisma/schema.prisma
RUN DATABASE_URL=postgresql://formly:formly@localhost:5432/formly npm run build --workspace @formly/web

FROM base AS web
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=builder --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
