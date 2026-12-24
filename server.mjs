import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createVite } from "vite";
import { loadOrBuild } from "./scan.mjs";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.join(rootDir, ".env");
const keySource = "/Users/philiphimmeroder/Desktop/jph/Projects/JPH Studios/chesshark/.env.local";

function readEnv(file) {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const cut = trimmed.indexOf("=");
    out[trimmed.slice(0, cut).trim()] = trimmed.slice(cut + 1).trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

function ensureEnv() {
  if (fs.existsSync(envFile) && readEnv(envFile).GEMINI_API_KEY) return;
  const source = readEnv(keySource);
  const key = source.GEMINI_API_KEY;
  if (!key) return;
  fs.writeFileSync(envFile, `GEMINI_API_KEY=${key}\nGEMINI_MODEL=${source.GEMINI_MODEL || "gemini-2.5-flash"}\n`, { mode: 0o600 });
}

ensureEnv();
const env = { ...readEnv(envFile), ...process.env };

let opened = null;
const lastFile = path.join(rootDir, ".opened");
const exampleDir = path.join(rootDir, "example");

function remember(folder) {
  opened = folder;
  fs.writeFileSync(lastFile, folder + "\n");
}

function restore() {
  const last = fs.existsSync(lastFile) ? fs.readFileSync(lastFile, "utf8").trim() : "";
  const folder =
    last && fs.existsSync(last) && fs.statSync(last).isDirectory()
      ? last
      : exampleDir;
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) return;
  remember(folder);
  loadOrBuild(folder, false);
}

restore();

function send(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function inside(root, rel) {
  const full = path.resolve(root, rel);
  const base = path.resolve(root);
  if (full !== base && !full.startsWith(base + path.sep)) return null;
  return full;
}

function chooseFolder() {
  return new Promise((resolve, reject) => {
    execFile(
      "osascript",
      ["-e", 'POSIX path of (choose folder with prompt "Projekt für JPH-Trace")'],
      (error, stdout) => {
        if (error) return resolve(null);
        resolve(stdout.trim().replace(/\/$/, ""));
      },
    );
  });
}

async function gemini(prompt) {
  const key = env.GEMINI_API_KEY;
  if (!key) {
    const error = new Error("Kein Gemini-Schlüssel.");
    error.status = 503;
    throw error;
  }
  const model = env.GEMINI_MODEL || "gemini-2.5-flash";
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
  });
  if (!response.ok) {
    const error = new Error("Gemini hat nicht geantwortet.");
    error.status = 502;
    throw error;
  }
  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((part) => part.text).join("") || "";
  if (!text) {
    const error = new Error("Gemini hat keinen Text geschickt.");
    error.status = 502;
    throw error;
  }
  return text;
}

async function handle(req, res) {
  const url = new URL(req.url, "http://127.0.0.1");
  if (req.method === "POST" && url.pathname === "/api/open") {
    const body = await readBody(req);
    const folder = body.path || (await chooseFolder());
    if (!folder) return send(res, 200, { cancelled: true });
    if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
      return send(res, 400, { error: "Der Ordner ist nicht da." });
    }
    remember(folder);
    const map = loadOrBuild(folder, Boolean(body.rebuild));
    return send(res, 200, { root: folder, map });
  }
  if (req.method === "GET" && url.pathname === "/api/current") {
    if (!opened) return send(res, 200, { root: null, map: null });
    return send(res, 200, { root: opened, map: loadOrBuild(opened, false) });
  }
  if (req.method === "GET" && url.pathname === "/api/file") {
    if (!opened) return send(res, 400, { error: "Kein Projekt offen." });
    const rel = url.searchParams.get("path") || "";
    const full = inside(opened, rel);
    if (!full || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
      return send(res, 404, { error: "Die Datei ist nicht da." });
    }
    const text = fs.readFileSync(full, "utf8");
    return send(res, 200, { path: rel, text });
  }
  if (req.method === "POST" && url.pathname === "/api/ask") {
    if (!opened) return send(res, 400, { error: "Kein Projekt offen." });
    const body = await readBody(req);
    const full = inside(opened, body.path || "");
    if (!full || !fs.existsSync(full)) return send(res, 404, { error: "Die Datei ist nicht da." });
    let text = fs.readFileSync(full, "utf8");
    let cut = false;
    if (text.length > 80_000) {
      text = text.slice(0, 80_000);
      cut = true;
    }
    const kind = body.kind === "review" ? "review" : "summary";
    const lang = body.lang === "en" ? "en" : "de";
    const calls = Array.isArray(body.calls) ? body.calls.join(", ") : "";
    const calledBy = Array.isArray(body.calledBy) ? body.calledBy.join(", ") : "";
    const rules =
      lang === "en"
        ? "Write in English. Short sentences. No markdown: no hashes, no asterisks, no backticks, no bullet marks. No introduction and no closing line. Use the file names."
        : "Schreib auf Deutsch. Kurze Sätze. Kein Markdown: keine Rauten, keine Sternchen, keine Backticks, keine Aufzählungszeichen. Keine Einleitung und kein Schlusssatz. Nenne die Dateinamen.";
    const prompt =
      kind === "summary"
        ? `${rules}\nSay what this file does in at most five sentences. Then one sentence for each linked file: what this file gives it or takes from it.\nThis file calls: ${calls || "none"}.\nCalled by: ${calledBy || "none"}.\n\nFile: ${body.path}\n\n${text}`
        : `${rules}\nCheck this file. Three parts, in this order. Start each part with its own line, exactly ${lang === "en" ? "Errors, then Security, then Code" : "Fehler, then Sicherheit, then Code"}. After that line, one line per finding, with the place in the file. Code means every line must be needed: name unused code, extra options, copies, and code that should not exist. Smallest real fix. Do not invent lines. If a part has nothing, say so in one sentence. Do not change the file.\n\nFile: ${body.path}\n\n${text}`;
    try {
      const answer = await gemini(prompt);
      return send(res, 200, { text: cut ? answer + "\n\nDie Datei war länger. Gelesen wurden die ersten 80000 Zeichen." : answer });
    } catch (error) {
      return send(res, error.status || 502, { error: error.message || "Die Prüfung geht gerade nicht." });
    }
  }
  return false;
}

const vite = await createVite({
  root: rootDir,
  server: { middlewareMode: true },
  appType: "spa",
});

const server = http.createServer(async (req, res) => {
  try {
    if (req.url?.startsWith("/api/")) {
      const handled = await handle(req, res);
      if (handled !== false) return;
      return send(res, 404, { error: "Unbekannt." });
    }
    vite.middlewares(req, res);
  } catch (error) {
    send(res, 500, { error: "Der Server ist hängen geblieben." });
  }
});

server.listen(8787, "127.0.0.1", () => {
  console.log("JPH-Trace auf http://127.0.0.1:8787");
  execFile("open", ["http://127.0.0.1:8787"]);
});
