FROM node:20-alpine AS base
WORKDIR /app

FROM base AS install
COPY package.json package-lock.json* ./
RUN npm ci

FROM base AS build
COPY package.json package-lock.json* ./
COPY apps/app/package.json apps/app/
COPY packages/shared/package.json packages/shared/
RUN npm ci
COPY . .
RUN npm run build --filter=@formly/app

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=install /app/node_modules ./node_modules
COPY --from=build /app/apps/app/.next ./.next
COPY --from=build /app/apps/app/public ./public
COPY --from=build /app/apps/app/start.js ./start.js 2>/dev/null || true
EXPOSE 3000
CMD ["next", "start"]
