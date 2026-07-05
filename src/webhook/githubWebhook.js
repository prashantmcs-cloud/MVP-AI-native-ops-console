const crypto = require("crypto");

// Verifies GitHub's HMAC signature so we know the payload really came
// from GitHub and wasn't forged by a third party hitting our public endpoint.
function verifySignature(secret, payloadBuffer, signatureHeader) {
  if (!signatureHeader) return false;
  const expected =
    "sha256=" + crypto.createHmac("sha256", secret).update(payloadBuffer).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Registers POST /webhooks/github. `onMasterPush` is called with
// { repo, before, after, pusher, commits } only when the push landed on master.
function registerGithubWebhook(app, { secret, onMasterPush }) {
  app.post(
    "/webhooks/github",
    require("body-parser").json({
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    }),
    (req, res) => {
      const signature = req.header("X-Hub-Signature-256");
      if (!verifySignature(secret, req.rawBody, signature)) {
        return res.status(401).json({ error: "invalid signature" });
      }

      const event = req.header("X-GitHub-Event");
      if (event === "ping") return res.json({ pong: true });
      if (event !== "push") return res.status(202).json({ ignored: event });

      const body = req.body;
      if (body.ref !== "refs/heads/master" && body.ref !== "refs/heads/main") {
        return res.status(202).json({ ignored: body.ref });
      }
      if (!body.before || !body.after) {
        return res.status(400).json({ error: "missing commit range" });
      }

      // Respond immediately; GitHub expects a fast 2xx. Pipeline runs async.
      res.status(202).json({ accepted: true });

      onMasterPush({
        repo: body.repository.full_name,
        before: body.before,
        after: body.after,
        pusher: body.pusher?.name || "unknown",
        commits: body.commits || [],
      }).catch((err) => {
        console.error("[pipeline] failed:", err);
      });
    }
  );
}

module.exports = { registerGithubWebhook, verifySignature };
