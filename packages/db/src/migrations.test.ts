import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";

const folder = new URL("../drizzle", import.meta.url).pathname;

/** The migrations folder as it was before `tag` (journal cut there). */
function before(tag: string) {
	const dir = mkdtempSync(join(tmpdir(), "mylife-migrations-"));
	cpSync(folder, dir, { recursive: true });
	const journalPath = join(dir, "meta/_journal.json");
	const journal = JSON.parse(readFileSync(journalPath, "utf8"));
	journal.entries = journal.entries.slice(
		0,
		journal.entries.findIndex((e: { tag: string }) => e.tag === tag),
	);
	writeFileSync(journalPath, JSON.stringify(journal));
	return dir;
}

describe("0008: many calendars", () => {
	it("keeps an existing Proton link and its busy time", async () => {
		const db = drizzle(new PGlite());
		await migrate(db, { migrationsFolder: before("0008_narrow_deadpool") });
		await db.execute(sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES ('u1', 'Tom', 't@example.com', true, now(), now())`);
		await db.execute(
			sql`INSERT INTO calendar_feeds (user_id, url, event_count) VALUES ('u1', 'https://p.example/x', 1)`,
		);
		await db.execute(sql`INSERT INTO busy_events (id, user_id, uid, starts_at, ends_at, all_day)
			VALUES ('b1', 'u1', 'e1', now(), now() + interval '1 hour', false)`);

		await migrate(db, { migrationsFolder: folder });

		const feeds = (await db.execute(sql`SELECT id, user_id, name, url FROM calendar_feeds`)).rows;
		expect(feeds).toEqual([{ id: expect.any(String), user_id: "u1", name: "Proton", url: "https://p.example/x" }]);
		const busy = (await db.execute(sql`SELECT feed_id, title FROM busy_events`)).rows;
		expect(busy).toEqual([{ feed_id: feeds[0]?.id, title: null }]);
	}, 30_000); // two full PGlite migration runs; slow on a busy CI runner
});
