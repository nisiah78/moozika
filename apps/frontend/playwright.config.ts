import { defineConfig, devices } from "@playwright/test";

/**
 * Tests de régression visuelle du rendu de notation (StaffEditor/SolfaScore).
 * `next start` (jamais `next dev`, non déterministe — Fast Refresh/overlay) ;
 * PORT=3100 pour ne jamais entrer en collision avec un `next dev`/docker-up
 * local sur 3000. `npm run build` est un step CI séparé (voir
 * .github/workflows/visual-qa.yml) : si `webServer.command` faisait
 * `build && start`, une erreur de compilation se noierait dans un timeout
 * générique « webServer did not start in time ».
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["html", { outputFolder: "./e2e-report", open: "never" }]],

  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.01,
      animations: "disabled",
    },
  },

  use: {
    baseURL: "http://localhost:3100",
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },

  webServer: {
    command: "PORT=3100 npm run start",
    url: "http://localhost:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },

  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
