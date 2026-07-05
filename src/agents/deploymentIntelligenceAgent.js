const Anthropic = require("@anthropic-ai/sdk");

const SYSTEM_PROMPT = `You are the Deployment Intelligence Agent inside an automated QA platform.
You receive a structured git diff between the previous production build and the
latest one. Your job is to assess deployment risk and decide what a synthetic
testing engine should re-verify before this build is trusted.

Respond with STRICT JSON ONLY, no prose, no markdown fences, matching exactly:
{
  "riskScore": <integer 0-100>,
  "riskLevel": "low" | "medium" | "high" | "critical",
  "summary": "<2-3 sentence plain-English summary of what changed and why it matters>",
  "affectedAreas": ["auth" | "checkout" | "payments" | "search" | "navigation" | "api" | "ui" | "data" | "infra" | "other", ...],
  "testScenarios": [
    {
      "id": "<kebab-case-id>",
      "title": "<short scenario title>",
      "description": "<what the synthetic test should verify, in plain English>",
      "priority": "low" | "medium" | "high",
      "relatedFiles": ["<filenames from the diff this scenario is protecting>"]
    }
  ]
}
Generate between 2 and 6 testScenarios, prioritizing user-facing flows over internal refactors.`;

async function analyzeDeployment(diff) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const userPrompt = `Repository: ${diff.repo}
Previous build: ${diff.before}
Latest build: ${diff.after}
Commits in this push:
${diff.commitMessages.map((m) => `- ${m}`).join("\n")}

Files changed (${diff.stats.filesChanged} files, +${diff.stats.additions}/-${diff.stats.deletions}):
${diff.files
  .map(
    (f) =>
      `\n### ${f.filename} (${f.status}, +${f.additions}/-${f.deletions})\n${
        f.patch ? f.patch : "(binary or patch unavailable)"
      }`
  )
  .join("\n")}`;

  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 2000,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userPrompt }],
  });

  const text = response.content.find((b) => b.type === "text")?.text || "{}";
  return JSON.parse(stripFences(text));
}

function stripFences(text) {
  return text.replace(/```json|```/g, "").trim();
}

module.exports = { analyzeDeployment };
