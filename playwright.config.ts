import { defineConfig } from '@playwright/test'

// Set E2E_BASE_URL to test a running deployment. Otherwise start the API (from backend/) and
// `npm run dev` first; this config does not start them.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
  },
})
