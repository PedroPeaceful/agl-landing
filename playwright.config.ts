import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: 'tests/e2e',
	fullyParallel: false,
	workers: 1,
	timeout: 60000,
	use: {
		baseURL: 'http://127.0.0.1:5183',
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure'
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		command: 'pnpm dev --port 5183 --strictPort',
		url: 'http://127.0.0.1:5183/erro',
		reuseExistingServer: !process.env.CI,
		timeout: 60000
	}
});
