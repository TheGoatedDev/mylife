import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

/** Drops, recreates and migrates a throwaway database. Refuses names that don't end in _e2e. */
export async function resetDatabase(url: string) {
	const target = new URL(url);
	const name = target.pathname.slice(1);
	if (!/^[a-z0-9_]+_e2e$/.test(name)) throw new Error(`refusing to reset "${name}": only *_e2e databases`);
	const admin = new pg.Client({ connectionString: Object.assign(new URL(url), { pathname: "/postgres" }).toString() });
	await admin.connect();
	try {
		await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
		await admin.query(`CREATE DATABASE "${name}"`);
	} finally {
		await admin.end();
	}
	const pool = new pg.Pool({ connectionString: url });
	try {
		await migrate(drizzle(pool), { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
	} finally {
		await pool.end();
	}
}
