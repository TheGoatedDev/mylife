import { describe, expect, it } from "vitest";
import { createDb } from "./client";

describe("createDb", () => {
	it("survives the server dropping idle connections", () => {
		// e.g. Postgres restarting, or DROP DATABASE … WITH (FORCE); pg.Pool re-emits it as "error".
		const db = createDb("postgres://nobody@127.0.0.1:1/none") as unknown as { $client: NodeJS.EventEmitter };
		expect(() =>
			db.$client.emit("error", new Error("terminating connection due to administrator command")),
		).not.toThrow();
	});
});
