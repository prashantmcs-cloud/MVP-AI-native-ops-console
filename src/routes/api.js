const express = require("express");
const db = require("../store/db");

function buildApiRouter() {
  const router = express.Router();

  router.get("/runs", (_req, res) => {
    res.json({ runs: db.listRuns() });
  });

  router.get("/runs/:id", (req, res) => {
    const run = db.getRun(req.params.id);
    if (!run) return res.status(404).json({ error: "not found" });
    res.json({ run });
  });

  router.get("/runs/:id/tests/:testTitle", (req, res) => {
    const run = db.getRun(req.params.id);
    if (!run) return res.status(404).json({ error: "run not found" });
    const test = (run.testResults || []).find(
      (t) => encodeURIComponent(t.title) === req.params.testTitle
    );
    if (!test) return res.status(404).json({ error: "test not found" });
    res.json({ test });
  });

  return router;
}

module.exports = { buildApiRouter };
