// Produce a single file for Supabase's browser editor. Never includes env files.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
await mkdir("supabase/dashboard", { recursive: true });
const output = "supabase/dashboard/api.ts";
const result = spawnSync("./node_modules/.bin/deno", [
  "bundle", "--platform", "deno", "--packages", "external",
  "--external", "npm:*", "--output", output,
  "supabase/functions/api/index.ts",
], { stdio: "inherit" });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
const generated = await readFile(output, "utf8");
await writeFile(output,
  "// @ts-nocheck -- Generated JavaScript; typed source: functions/api/index.ts.\n" +
  "// Rebuild with npm run bundle:edge. No credentials are included.\n" + generated);
