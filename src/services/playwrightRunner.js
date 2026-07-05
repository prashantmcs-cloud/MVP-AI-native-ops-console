const { execFile } = require("child_process");
const fs = require("fs");
const path = require("path");

// Runs `npx playwright test` scoped to a single run's generated-tests folder,
// with video/screenshot/trace capture on, then parses the JSON reporter
// output into a simple per-test shape the dashboard can render directly.
function runPlaywright({ runId, testDir }) {
  return new Promise((resolve, reject) => {
    const outputDir = path.join(__dirname, "..", "..", "test-results", runId);
    const jsonReportPath = path.join(outputDir, "report.json");
    fs.mkdirSync(outputDir, { recursive: true });

    const args = [
      "playwright",
      "test",
      testDir,
      `--output=${outputDir}`,
      "--reporter=json",
    ];

    const child = execFile(
      "npx",
      args,
      {
        cwd: path.join(__dirname, "..", ".."),
        env: {
          ...process.env,
          PLAYWRIGHT_JSON_OUTPUT_NAME: jsonReportPath,
        },
        maxBuffer: 1024 * 1024 * 50,
      },
      (error) => {
        // Playwright exits non-zero when tests fail — that's expected,
        // not a real error. We only care whether the report file exists.
        try {
          const raw = fs.readFileSync(jsonReportPath, "utf-8");
          const report = JSON.parse(raw);
          resolve(parseReport(report, outputDir));
        } catch (parseErr) {
          reject(error || parseErr);
        }
      }
    );
  });
}

function parseReport(report, outputDir) {
  const tests = [];
  for (const suite of report.suites || []) {
    walkSuite(suite, tests, outputDir);
  }
  return {
    tests,
    passed: tests.filter((t) => t.status === "passed").length,
    failed: tests.filter((t) => t.status === "failed").length,
    skipped: tests.filter((t) => t.status === "skipped").length,
  };
}

function walkSuite(suite, acc, outputDir) {
  for (const spec of suite.specs || []) {
    const result = spec.tests?.[0]?.results?.[0];
    if (!result) continue;
    acc.push({
      title: spec.title,
      file: spec.file,
      status: result.status, // passed | failed | timedOut | skipped
      durationMs: result.duration,
      error: result.error ? result.error.message : null,
      stack: result.error ? result.error.stack : null,
      screenshot: findArtifact(result.attachments, "screenshot", outputDir),
      video: findArtifact(result.attachments, "video", outputDir),
      trace: findArtifact(result.attachments, "trace", outputDir),
    });
  }
  for (const child of suite.suites || []) walkSuite(child, acc, outputDir);
}

function findArtifact(attachments, namePart, outputDir) {
  const match = (attachments || []).find((a) =>
    (a.name || a.contentType || "").toLowerCase().includes(namePart)
  );
  return match ? match.path : null;
}

module.exports = { runPlaywright };
