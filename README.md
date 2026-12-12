# Formly

Formly is an AI-assisted form builder. Start with a prompt, a template, or an empty draft. Edit fields and pages, apply conditional rules, publish a public or sign-in-only link, and view or export responses as CSV. Respondents can attach files up to 5 MB each. Form owners and collaborators can download submitted files.

The product app lives in `apps/app` and the public website lives in `apps/website`. The product app uses PostgreSQL and keeps its Prisma schema and migrations in `apps/app/prisma`.

## Run locally

With Node.js 24 and Docker installed:

```bash
cp .env.example .env
openssl rand -base64 32
```

Set `AUTH_SECRET` in `.env` to the generated value, then run:

```bash
docker compose up
```

Open http://localhost:3000 and create an account with email and password. The development container installs the lockfile dependencies, generates the Prisma client, and applies migrations before starting the web application.

To run the web app directly against a local PostgreSQL database, set `DATABASE_URL` and `AUTH_SECRET` in the root `.env`, then run:

```bash
npm ci
npm run db:generate
npm run db:migrate
npm run dev
```

`npm run dev` starts both sites. Use `npm run dev:app` for the product app on port 3000 or `npm run dev:website` for the public website on port 3001.

AI generation and AI analysis require a Pro account and `OPENROUTER_API_KEY` in `.env`. The manual editor works without a provider. Attachments use PostgreSQL by default and use Cloudflare R2 when its account ID and access keys are configured. Anonymous single-response forms use a browser cookie. Sign-in-only forms enforce the limit per account.

Stripe subscriptions are optional. Configure `STRIPE_SECRET_KEY`, `STRIPE_PRO_PRICE_ID`, and `STRIPE_WEBHOOK_SECRET`. Register `/api/stripe/webhook` for Checkout completion and subscription create, update, and delete events. Payments collected by individual forms, email notifications, and custom outbound webhooks are legacy integration work.

## Test

Run type checking and the production build:

```bash
npm run typecheck --workspace @formly/app
npm run build
```

For the browser suite, use a disposable PostgreSQL database. Export its `DATABASE_URL` and a test-only `AUTH_SECRET`, apply migrations with `npm run db:migrate`, then run:

```bash
npx playwright install chromium
FORMLY_TEST_MANAGED_SERVER=1 npm run test:e2e --workspace @formly/app
```

Set `FORMLY_TEST_PRODUCTION=1` after building to test the standalone production process. The suite starts Formly on localhost port 13100 and a local AI fixture on port 13101. It uses the fixture to test generation, targeted edits, and invalid provider output without paid requests.

## Deploy

Set the production `AUTH_URL`, `AUTH_SECRET`, `POSTGRES_PASSWORD`, and a `DATABASE_URL` pointing to the Compose database service `postgres`. Then run `docker compose -f docker-compose.prod.yml up --build -d`. The migration service must succeed before the web container starts. Put an HTTPS reverse proxy in front of its localhost port.

For an existing database created with `prisma db push`, use a backup to verify that its schema matches the initial migration. Once confirmed, run `npx prisma migrate resolve --applied 20261208000000_initial --schema apps/app/prisma/schema.prisma` against that database, then apply the remaining migrations with `npm run db:migrate`.
