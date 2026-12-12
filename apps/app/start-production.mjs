import { cpSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = new URL("./", import.meta.url);
const server = new URL(".next/standalone/apps/app/server.js", root);
if (!existsSync(server)) {
  console.error("Run the Formly production build before starting the app.");
  process.exit(1);
}
cpSync(new URL(".next/static/", root), new URL(".next/standalone/apps/app/.next/static/", root), { recursive: true });
const child = spawn(process.execPath, [fileURLToPath(server)], {
  stdio: "inherit",
  env: { ...process.env, HOSTNAME: process.env.FORMLY_HOSTNAME ?? "0.0.0.0" },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => { process.exitCode = code ?? 1; });
