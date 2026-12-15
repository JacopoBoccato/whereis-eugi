// Publish only these static files. Never copy secrets, test dependencies or backend source.
import { cp, mkdir, rm } from "node:fs/promises";
await rm("dist", { recursive: true, force: true });
await mkdir("dist/src", { recursive: true });
for (const file of [
  "index.html",
  "styles.css",
  "config.js",
  "sw.js",
  "manifest.webmanifest",
  ".nojekyll",
  "assets",
  "src",
])
  await cp(file, `dist/${file}`, { recursive: true });
await mkdir("dist/supabase/functions/_shared", { recursive: true });
for(const name of ['format.js','schedule.js'])await cp(`supabase/functions/_shared/${name}`,`dist/supabase/functions/_shared/${name}`);
await cp(
  "supabase/functions/_shared/weekly.js",
  "dist/supabase/functions/_shared/weekly.js",
);
console.log(
  "Static site ready in dist/. No credentials or server code included.",
);
