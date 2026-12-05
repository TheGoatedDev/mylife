import { execSync } from "node:child_process";
import { serveFixtures } from "./fixtures/serve";

// Fresh mylife_e2e database with the owner account before every run.
export const FIXTURE_PORT = 5199;

export default async function globalSetup() {
	// Against a running server, the database was reset before that server started.
	if (!process.env.E2E_BASE_URL)
		execSync("pnpm --filter @mylife/api e2e:reset", {
			stdio: "inherit",
			env: {
				...process.env,
				DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgres://mylife:mylife@localhost:5433/mylife_e2e",
			},
		});
	// The API fetches the Proton-like feed from here; returned function is the teardown.
	return serveFixtures(FIXTURE_PORT);
}
