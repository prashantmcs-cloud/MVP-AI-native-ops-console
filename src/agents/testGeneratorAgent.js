const fs = require("fs");
const path = require("path");
const Anthropic = require("@anthropic-ai/sdk");

const SYSTEM_PROMPT = `You are the Test Generator Agent inside an automated QA platform.
Given one test scenario derived from a code diff, write a single runnable
Playwright test (TypeScript, @playwright/test) that verifies it against the
provided base URL. Use resilient selectors (roles, text, test-ids) and sensible
waits. Keep it to one focused test per scenario (a single test() block, or a
small handful of steps within it) — do not write a whole suite.

Respond with STRICT JSON ONLY:
{
  "filename": "<kebab-case-scenario-id>.spec.ts",
  "code": "<the full file contents as a string, including imports>"
}`;

async function generateTest(scenario, targetAppUrl) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const userPrompt = `Base URL to test against: ${targetAppUrl}

Scenario:
- id: ${scenario.id}
- title: ${scenario.title}
- description: ${scenario.description}
- priority: ${scenario.priority}
- related files: ${(scenario.relatedFiles || []).join(", ") || "n/a"}`;

  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 1500,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userPrompt }],
  });

  const text = response.content.find((b) => b.type === "text")?.text || "{}";
  const parsed = JSON.parse(text.replace(/```json|```/g, "").trim());
  return parsed; // { filename, code }
}

// Generates one spec file per scenario and writes them to
// generated-tests/<runId>/, returning the file paths for the runner.
async function generateTestsForRun({ runId, scenarios, targetAppUrl }) {
  const dir = path.join(__dirname, "..", "..", "generated-tests", runId);
  fs.mkdirSync(dir, { recursive: true });

  const results = [];
  for (const scenario of scenarios) {
    const { filename, code } = await generateTest(scenario, targetAppUrl);
    const filePath = path.join(dir, filename);
    fs.writeFileSync(filePath, code, "utf-8");
    results.push({ scenarioId: scenario.id, title: scenario.title, filePath, filename });
  }
  return { dir, tests: results };
}

module.exports = { generateTest, generateTestsForRun };
