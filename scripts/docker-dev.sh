#!/usr/bin/env bash
set -euo pipefail
cd /app
npm ci
npx prisma generate --schema apps/app/prisma/schema.prisma
npx prisma migrate deploy --schema apps/app/prisma/schema.prisma
exec npm run dev --workspace @formly/app -- --hostname 0.0.0.0 --port 3000
