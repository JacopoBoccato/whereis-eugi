// Separate processes keep DOM globals and auth mocks isolated. No external traffic.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
let failed = false;
for (const file of readdirSync(new URL(".", import.meta.url))
  .filter((f) => f.endsWith(".test.js"))
  .sort()) {
  const result = spawnSync(
    process.execPath,
    [new URL(file, import.meta.url).pathname],
    { stdio: "inherit" },
  );
  if (result.status !== 0) failed = true;
}
process.exitCode = failed ? 1 : 0;
