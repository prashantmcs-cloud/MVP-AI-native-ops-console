const fetch = require("node-fetch");

// Uses GitHub's Compare API instead of a local clone — no disk checkout
// needed, and it gives us patch-level diffs plus stats directly.
async function getCommitDiff({ repo, before, after, token }) {
  const url = `https://api.github.com/repos/${repo}/compare/${before}...${after}`;
  const resp = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });

  if (!resp.ok) {
    throw new Error(`GitHub compare failed: ${resp.status} ${await resp.text()}`);
  }

  const data = await resp.json();

  const files = (data.files || []).map((f) => ({
    filename: f.filename,
    status: f.status, // added | modified | removed | renamed
    additions: f.additions,
    deletions: f.deletions,
    changes: f.changes,
    patch: f.patch ? f.patch.slice(0, 6000) : null, // cap patch size sent to the LLM
  }));

  return {
    repo,
    before,
    after,
    aheadBy: data.ahead_by,
    behindBy: data.behind_by,
    totalCommits: data.total_commits,
    commitMessages: (data.commits || []).map((c) => c.commit.message),
    files,
    stats: {
      filesChanged: files.length,
      additions: files.reduce((s, f) => s + f.additions, 0),
      deletions: files.reduce((s, f) => s + f.deletions, 0),
    },
  };
}

module.exports = { getCommitDiff };
