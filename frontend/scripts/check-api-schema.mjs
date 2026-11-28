// Fails when src/lib/api/schema.d.ts is not what openapi-typescript writes
// from ../openapi.json today. Written in Node so it runs on Windows and Linux.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const committed = join(root, "src", "lib", "api", "schema.d.ts");
const cli = join(root, "node_modules", "openapi-typescript", "bin", "cli.js");
const tmp = mkdtempSync(join(tmpdir(), "plates-api-schema-"));
const generated = join(tmp, "schema.d.ts");

try {
  execFileSync(process.execPath, [cli, join(root, "..", "openapi.json"), "-o", generated], {
    stdio: ["ignore", "ignore", "inherit"],
  });
  if (readFileSync(generated, "utf8") !== readFileSync(committed, "utf8")) {
    console.error(
      "src/lib/api/schema.d.ts is out of date with openapi.json. Run `npm run gen:api` and commit the result.",
    );
    process.exitCode = 1;
  } else {
    console.log("src/lib/api/schema.d.ts matches openapi.json.");
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
