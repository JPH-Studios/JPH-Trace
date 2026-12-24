import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { buildMap, loadOrBuild } from "./scan.mjs";

test("a local import becomes an edge and the unused file stays the entry", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jph-trace-"));
  fs.writeFileSync(path.join(root, "main.js"), 'import { hi } from "./lib.js";\n');
  fs.writeFileSync(path.join(root, "lib.js"), "export function hi() {}\n");
  const map = buildMap(root);
  assert.equal(map.entry, "main.js");
  assert.deepEqual(map.edges, [{ from: "main.js", to: "lib.js" }]);
  fs.rmSync(root, { recursive: true });
});

test("a saved jph-trace.json is kept until a rebuild", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jph-trace-"));
  fs.writeFileSync(path.join(root, "main.js"), "console.log(1)\n");
  const first = loadOrBuild(root, false);
  first.entry = "manual.js";
  fs.writeFileSync(path.join(root, "jph-trace.json"), JSON.stringify(first));
  const kept = loadOrBuild(root, false);
  assert.equal(kept.entry, "manual.js");
  const rebuilt = loadOrBuild(root, true);
  assert.equal(rebuilt.entry, "main.js");
  fs.rmSync(root, { recursive: true });
});
