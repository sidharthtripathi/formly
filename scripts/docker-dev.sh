#!/usr/bin/env bash
set -euo pipefail
cd /app
npm install
npx prisma generate --schema apps/web/prisma/schema.prisma
npx prisma db push --schema apps/web/prisma/schema.prisma
exec npm run dev --workspace @formly/web -- --hostname 0.0.0.0 --port 3000
