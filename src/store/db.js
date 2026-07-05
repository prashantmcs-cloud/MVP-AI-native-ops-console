// Minimal file-backed store. Swap for Postgres/Mongo later —
// the shape of a "run" is the only contract the rest of the app relies on.
const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "..", "data");
const DB_FILE = path.join(DATA_DIR, "runs.json");

function ensure() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify({ runs: [] }, null, 2));
}

function readAll() {
  ensure();
  return JSON.parse(fs.readFileSync(DB_FILE, "utf-8"));
}

function writeAll(data) {
  ensure();
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function createRun(run) {
  const data = readAll();
  data.runs.unshift(run);
  writeAll(data);
  return run;
}

function updateRun(runId, patch) {
  const data = readAll();
  const idx = data.runs.findIndex((r) => r.id === runId);
  if (idx === -1) return null;
  data.runs[idx] = { ...data.runs[idx], ...patch };
  writeAll(data);
  return data.runs[idx];
}

function getRun(runId) {
  const data = readAll();
  return data.runs.find((r) => r.id === runId) || null;
}

function listRuns() {
  return readAll().runs;
}

module.exports = { createRun, updateRun, getRun, listRuns };
