// @ts-check
const { defineConfig, devices } = require("@playwright/test");

module.exports = defineConfig({
  timeout: 30_000,
  retries: 0,
  reporter: [["json", { outputFile: "test-results/last-report.json" }]],
  use: {
    baseURL: process.env.TARGET_APP_URL,
    video: "on",
    screenshot: "on",
    trace: "on",
    actionTimeout: 10_000,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
});
