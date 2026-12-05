import { defineConfig, devices } from "@playwright/test";

// E2E runs against its own database and ports so it never touches dev data or dev servers.
const DB = process.env.E2E_DATABASE_URL ?? "postgres://mylife:mylife@localhost:5433/mylife_e2e";
const API_PORT = 3210;
// E2E_BASE_URL: test an already running server (the built image in CI; see .github/workflows/ci.yml)
// instead of starting the API and Vite here.
const EXTERNAL = process.env.E2E_BASE_URL;
const WEB = EXTERNAL ?? "http://localhost:5180";
const apiEnv = {
	DATABASE_URL: DB,
	BETTER_AUTH_URL: WEB,
	BETTER_AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-1234",
	PORT: String(API_PORT),
	ICS_ALLOW_HTTP: "true", // the feed fixture is served over http on 127.0.0.1
	// Test-only key pair; the fake push service (e2e/fixtures/serve.ts) has a self-signed cert.
	VAPID_PUBLIC_KEY: "BPCXDDY8-pDY2B7IZFAo6jTKwHbmHhgc_fiN3ahAVMhL6Hxc-b8f9Oj302VkoANOsLkq9Im2LCt3-H18JsiPnkU",
	VAPID_PRIVATE_KEY: "8JZY_OSGxavyFO01pr8I3l_TuHXEfvYNnjwbVfCHPWM",
	NODE_TLS_REJECT_UNAUTHORIZED: "0",
};

export default defineConfig({
	testDir: "./e2e",
	globalSetup: "./e2e/global-setup.ts",
	fullyParallel: false,
	workers: 1,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? "github" : "list",
	use: {
		baseURL: WEB,
		timezoneId: "Europe/London",
		locale: "en-GB",
		trace: "retain-on-failure",
		// Settled styles for axe (no mid-transition contrast) and covers the reduced-motion path.
		contextOptions: { reducedMotion: "reduce" },
		screenshot: "only-on-failure",
	},
	projects: [
		{ name: "setup", testMatch: /auth\.setup\.ts/ },
		{
			name: "desktop",
			use: {
				...devices["Desktop Chrome"],
				viewport: { width: 1440, height: 900 },
				storageState: "e2e/.auth/owner.json",
			},
			dependencies: ["setup"],
			testIgnore: /(auth\.setup|login|phone)\.spec\.ts|auth\.setup\.ts/,
		},
		{ name: "anonymous", use: { ...devices["Desktop Chrome"] }, testMatch: /login\.spec\.ts/ },
		{
			name: "phone",
			use: { ...devices["Pixel 7"], storageState: "e2e/.auth/owner.json" },
			dependencies: ["setup"],
			testMatch: /phone\.spec\.ts/,
		},
	],
	webServer: EXTERNAL
		? []
		: [
				{
					command: "pnpm --filter @mylife/api start",
					url: `http://localhost:${API_PORT}/health`,
					env: apiEnv,
					reuseExistingServer: false,
					timeout: 60_000,
				},
				{
					command: "pnpm vite --port 5180 --strictPort --bypass-lock", // dev server may run alongside on 5173
					url: WEB,
					env: { API_URL: `http://localhost:${API_PORT}` },
					reuseExistingServer: false,
					timeout: 60_000,
				},
			],
});
