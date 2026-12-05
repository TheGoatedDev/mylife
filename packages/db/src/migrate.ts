import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

/** Applies pending migrations. Safe to run twice: applied ones are skipped. */
export async function migrateDatabase(url: string) {
	const pool = new pg.Pool({ connectionString: url, max: 1 });
	try {
		await migrate(drizzle(pool), { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
	} finally {
		await pool.end();
	}
}
