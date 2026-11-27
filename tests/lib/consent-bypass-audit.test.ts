import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { findHardcodedTrackers, type SourceFile } from "@/lib/analytics/consent-bypass-probe";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, "../..");

function collectSources(directory: string, files: SourceFile[]) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "dist") continue;
      collectSources(fullPath, files);
      continue;
    }
    if (!/\.(ts|tsx|js|jsx|html)$/.test(entry.name)) continue;
    if (/\.(test|spec)\./.test(entry.name)) continue;
    files.push({ path: fullPath, source: readFileSync(fullPath, "utf8") });
  }
}

describe("consent bypass source audit", () => {
  it("finds no tracker host hardcoded outside the consent gate", () => {
    const files: SourceFile[] = [
      { path: join(repoRoot, "index.html"), source: readFileSync(join(repoRoot, "index.html"), "utf8") },
    ];
    collectSources(join(repoRoot, "src"), files);

    const findings = findHardcodedTrackers(files);
    expect(findings).toEqual([]);
  });
});
