import fs from "node:fs";
import path from "node:path";

const SKIP = new Set([
  "node_modules",
  ".git",
  "dist",
  ".venv",
  ".build",
  "__pycache__",
  "game",
  "kept-mods",
]);

const SHOW = new Set([
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".mjs",
  ".cjs",
  ".py",
  ".swift",
  ".md",
  ".json",
  ".css",
  ".html",
  ".txt",
]);

const CODE = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".py", ".swift"]);

export function walk(root) {
  const files = [];
  const go = (dir) => {
    for (const name of fs.readdirSync(dir)) {
      if (SKIP.has(name) || name.startsWith(".")) continue;
      const full = path.join(dir, name);
      const stat = fs.statSync(full);
      if (stat.isDirectory()) go(full);
      else if (name !== "package-lock.json" && name !== "jph-trace.json" && SHOW.has(path.extname(name)) && stat.size < 400_000) {
        files.push(path.relative(root, full).split(path.sep).join("/"));
      }
    }
  };
  go(root);
  return files.sort();
}

function read(root, rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function existing(root, rel, files) {
  const clean = rel.split(path.sep).join("/");
  return files.includes(clean) ? clean : null;
}

function resolveJs(root, from, spec, files) {
  if (!spec.startsWith(".")) return null;
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  const tries = [
    base,
    ...[".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json"].map((ext) => base + ext),
    ...["index.ts", "index.tsx", "index.js", "index.jsx"].map((name) => path.posix.join(base, name)),
  ];
  for (const item of tries) {
    const hit = existing(root, item, files);
    if (hit) return hit;
  }
  return null;
}

function resolvePy(root, from, spec, files) {
  const parts = spec.split(".");
  const bases = [];
  if (spec.startsWith(".")) {
    const up = spec.match(/^\.+/)[0].length - 1;
    let dir = path.posix.dirname(from);
    for (let i = 0; i < up; i++) dir = path.posix.dirname(dir);
    const rest = spec.replace(/^\.+/, "");
    bases.push(path.posix.join(dir, rest.replaceAll(".", "/")));
  } else {
    bases.push(parts.join("/"));
    bases.push(path.posix.join(path.posix.dirname(from), parts.join("/")));
  }
  for (const base of bases) {
    for (const item of [base + ".py", path.posix.join(base, "__init__.py")]) {
      const hit = existing(root, item, files);
      if (hit) return hit;
    }
  }
  return null;
}

function resolveSwift(spec, files) {
  const hit = files.find((file) => path.posix.basename(file, ".swift") === spec && file.endsWith(".swift"));
  return hit || null;
}

export function edgesFor(root, files) {
  const edges = [];
  const add = (from, to) => {
    if (to && to !== from && !edges.some((edge) => edge.from === from && edge.to === to)) {
      edges.push({ from, to });
    }
  };
  for (const file of files) {
    const ext = path.posix.extname(file);
    if (!CODE.has(ext)) continue;
    const text = read(root, file);
    if (ext === ".py") {
      for (const match of text.matchAll(/^\s*(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))/gm)) {
        add(file, resolvePy(root, file, match[1] || match[2], files));
      }
    } else if (ext === ".swift") {
      for (const match of text.matchAll(/^\s*import\s+(\w+)/gm)) {
        add(file, resolveSwift(match[1], files));
      }
    } else {
      for (const match of text.matchAll(/(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)) {
        add(file, resolveJs(root, file, match[1], files));
      }
    }
  }
  return edges;
}

export function pickEntry(root, files, edges) {
  const incoming = new Set(edges.map((edge) => edge.to));
  const open = files.filter((file) => CODE.has(path.posix.extname(file)) && !incoming.has(file));
  const named = open.find((file) => /(^|\/)(main|index|app)\.(swift|py|ts|tsx|js|jsx|mjs)$/.test(file));
  if (named) return named;
  const pkg = path.join(root, "package.json");
  if (fs.existsSync(pkg)) {
    try {
      const main = JSON.parse(fs.readFileSync(pkg, "utf8")).main;
      if (typeof main === "string") {
        const hit = files.find((file) => file === main || file === main.replace(/^\.\//, ""));
        if (hit) return hit;
      }
    } catch {
      // package.json is not the map
    }
  }
  return open[0] || files[0] || null;
}

export function buildMap(root) {
  const files = walk(root);
  const edges = edgesFor(root, files);
  return {
    entry: pickEntry(root, files, edges),
    files: files.map((file) => ({
      path: file,
      name: path.posix.basename(file),
      ext: path.posix.extname(file) || "",
    })),
    edges,
  };
}

export function mapPath(root) {
  return path.join(root, "jph-trace.json");
}

export function loadOrBuild(root, rebuild) {
  const file = mapPath(root);
  if (!rebuild && fs.existsSync(file)) {
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    if (saved && Array.isArray(saved.files) && Array.isArray(saved.edges)) return saved;
  }
  const map = buildMap(root);
  fs.writeFileSync(file, JSON.stringify(map, null, 2) + "\n");
  return map;
}
