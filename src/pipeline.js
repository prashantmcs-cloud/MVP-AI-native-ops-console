const { v4: uuid } = require("uuid");
const db = require("./store/db");
const { getCommitDiff } = require("./services/gitDiffService");
const { analyzeDeployment } = require("./agents/deploymentIntelligenceAgent");
const { generateTestsForRun } = require("./agents/testGeneratorAgent");
const { runPlaywright } = require("./services/playwrightRunner");
const { analyzeAllFailures } = require("./agents/rootCauseAgent");

// Orchestrates the full commit -> diff -> risk -> tests -> execution -> RCA
// cycle for a single push event, persisting state and emitting a WS event
// after every stage so the dashboard can render progress live.
function createPipeline({ broadcast }) {
  async function runPipeline({ repo, before, after, pusher, commits }) {
    const runId = uuid();
    const startedAt = new Date().toISOString();

    let run = db.createRun({
      id: runId,
      repo,
      before,
      after,
      pusher,
      commits,
      status: "diffing",
      startedAt,
      stages: [{ stage: "diffing", startedAt }],
    });
    emit(runId, "diffing", run);

    // 1. Diff previous vs latest build
    const diff = await getCommitDiff({
      repo,
      before,
      after,
      token: process.env.GITHUB_TOKEN,
    });
    run = advance(runId, "analyzing", { diff });
    emit(runId, "analyzing", run);

    // 2. Deployment Intelligence Agent: risk + scenarios
    const intelligence = await analyzeDeployment(diff);
    run = advance(runId, "generating_tests", { intelligence });
    emit(runId, "generating_tests", run);

    // 3. Test Generator Agent: real Playwright specs on disk
    const generated = await generateTestsForRun({
      runId,
      scenarios: intelligence.testScenarios,
      targetAppUrl: process.env.TARGET_APP_URL,
    });
    run = advance(runId, "executing", { generatedTests: generated.tests });
    emit(runId, "executing", run);

    // 4. Playwright Execution Engine: run them, capture video/screenshots
    const execution = await runPlaywright({ runId, testDir: generated.dir });
    run = advance(runId, "root_cause", {
      testResults: execution.tests,
      summary: {
        passed: execution.passed,
        failed: execution.failed,
        skipped: execution.skipped,
      },
    });
    emit(runId, "root_cause", run);

    // 5. Root Cause Agent: explain every failure
    const rootCauses = await analyzeAllFailures({ testResults: execution.tests, diff });
    run = advance(runId, "complete", {
      rootCauses,
      completedAt: new Date().toISOString(),
    });
    emit(runId, "complete", run);

    return run;
  }

  function advance(runId, stage, patch) {
    const existing = db.getRun(runId);
    const stages = [...(existing.stages || []), { stage, startedAt: new Date().toISOString() }];
    return db.updateRun(runId, { ...patch, status: stage, stages });
  }

  function emit(runId, stage, run) {
    broadcast({ type: "stage", runId, stage, run });
  }

  return { runPipeline };
}

module.exports = { createPipeline };
