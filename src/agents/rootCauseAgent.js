const Anthropic = require("@anthropic-ai/sdk");

const SYSTEM_PROMPT = `You are the Root Cause Agent inside an automated QA platform.
You receive one failed Playwright test's error message, stack trace, and the
diff that triggered this test run. Determine why it most likely failed.

Respond with STRICT JSON ONLY:
{
  "rootCause": "<1-3 sentence explanation of the most likely cause>",
  "classification": "regression" | "flaky" | "environment" | "test-bug",
  "confidence": <integer 0-100>,
  "suggestedFix": "<concrete, actionable next step>",
  "relatedChange": "<the specific file/diff line this most likely traces back to, or 'unclear'>"
}`;

async function analyzeFailure({ test, diff }) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const userPrompt = `Failed test: ${test.title}
File: ${test.file}
Duration: ${test.durationMs}ms

Error message:
${test.error || "(no error message captured)"}

Stack trace:
${(test.stack || "(none)").slice(0, 3000)}

Deployment diff context (previous build ${diff.before} -> latest build ${diff.after}):
Changed files: ${diff.files.map((f) => f.filename).join(", ")}
Commit messages:
${diff.commitMessages.map((m) => `- ${m}`).join("\n")}`;

  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 800,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userPrompt }],
  });

  const text = response.content.find((b) => b.type === "text")?.text || "{}";
  return JSON.parse(text.replace(/```json|```/g, "").trim());
}

// Runs root-cause analysis for every failed test in a run, in parallel.
async function analyzeAllFailures({ testResults, diff }) {
  const failed = testResults.filter((t) => t.status === "failed" || t.status === "timedOut");
  const analyses = await Promise.all(
    failed.map(async (t) => ({ testTitle: t.title, ...(await analyzeFailure({ test: t, diff })) }))
  );
  return analyses;
}

module.exports = { analyzeFailure, analyzeAllFailures };
