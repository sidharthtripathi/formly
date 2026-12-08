import { defineConfig } from "@playwright/test";

const baseURL = process.env.FORMLY_TEST_URL ?? "http://localhost:13100";
const production = process.env.FORMLY_TEST_PRODUCTION === "1";
const managed = process.env.FORMLY_TEST_MANAGED_SERVER === "1";
if (managed && (!process.env.DATABASE_URL || !process.env.AUTH_SECRET)) {
  throw new Error("Set DATABASE_URL to a disposable database and configure AUTH_SECRET before running managed tests.");
}

export default defineConfig({
  testDir: "./e2e",
  timeout: 120000,
  expect: { timeout: 25000 },
  workers: 1,
  webServer: managed ? [
    { command: "node e2e/mock-provider.mjs", url: "http://127.0.0.1:13101/health" },
    {
      command: production ? "npm run start" : "npm run dev -- --hostname localhost --port 13100",
      url: `${baseURL}/login`,
      timeout: 120000,
      env: {
        AUTH_URL: baseURL, AUTH_TRUST_HOST: "true", NEXT_TELEMETRY_DISABLED: "1",
        PORT: "13100", FORMLY_HOSTNAME: "localhost",
        OPENAI_API_KEY: "formly-test-key", OPENAI_BASE_URL: "http://127.0.0.1:13101/v1",
        XAI_API_KEY: "", DEEPSEEK_API_KEY: "",
      },
    },
  ] : undefined,
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.FORMLY_TEST_BROWSER },
    trace: "retain-on-failure",
  },
});
