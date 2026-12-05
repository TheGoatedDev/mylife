import { execSync } from "node:child_process";

// Fresh mylife_e2e database with the owner account before every run.
export default function globalSetup() {
	execSync("pnpm --filter @mylife/api e2e:reset", {
		stdio: "inherit",
		env: {
			...process.env,
			DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgres://mylife:mylife@localhost:5433/mylife_e2e",
		},
	});
}
