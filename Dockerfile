FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS dependencies
COPY package.json package-lock.json ./
COPY apps/website/package.json apps/website/
COPY apps/app/package.json apps/app/
COPY packages/shared/package.json packages/shared/
RUN npm ci

FROM dependencies AS migrate
COPY apps/app/prisma apps/app/prisma
CMD ["./node_modules/.bin/prisma", "migrate", "deploy", "--schema", "apps/app/prisma/schema.prisma"]

FROM dependencies AS builder
COPY . .
RUN ./node_modules/.bin/prisma generate --schema apps/app/prisma/schema.prisma
RUN DATABASE_URL=postgresql://formly:formly@localhost:5432/formly npm run build --workspace @formly/app

FROM base AS web
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=builder --chown=node:node /app/apps/app/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/app/.next/static ./apps/app/.next/static
USER node
EXPOSE 3000
CMD ["node", "apps/app/server.js"]
