#!/usr/bin/env bash
set -euo pipefail
cd /app
npm ci
npx prisma generate --schema apps/web/prisma/schema.prisma
npx prisma migrate deploy --schema apps/web/prisma/schema.prisma
exec npm run dev --workspace @formly/web -- --hostname 0.0.0.0 --port 3000
