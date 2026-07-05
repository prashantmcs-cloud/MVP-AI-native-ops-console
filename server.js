require("dotenv").config();
const express = require("express");
const path = require("path");
const http = require("http");

const { registerGithubWebhook } = require("./src/webhook/githubWebhook");
const { buildApiRouter } = require("./src/routes/api");
const { createBroadcaster } = require("./src/ws");
const { createPipeline } = require("./src/pipeline");

const app = express();
const server = http.createServer(app);

const { broadcast } = createBroadcaster(server);
const { runPipeline } = createPipeline({ broadcast });

registerGithubWebhook(app, {
  secret: process.env.GITHUB_WEBHOOK_SECRET,
  onMasterPush: runPipeline,
});

app.use("/api", buildApiRouter());
app.use("/artifacts", express.static(path.join(__dirname, "test-results")));
app.use("/", express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 8787;
server.listen(PORT, () => {
  console.log(`Deployment Intelligence listening on :${PORT}`);
  console.log(`Webhook endpoint: POST /webhooks/github`);
  console.log(`Dashboard API:    GET  /api/runs`);
});
