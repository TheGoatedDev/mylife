import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import pg from "pg";
import * as schema from "./schema";

export { schema };
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export function createDb(url: string): Db {
	const pool = new pg.Pool({ connectionString: url });
	// An idle client dropped by the server (restart, forced disconnect) is emitted here; without a listener
	// it crashes the process. The pool replaces the client on the next query.
	pool.on("error", (e) => console.error(`postgres pool: ${e.message}`));
	return drizzlePg(pool, { schema });
}
