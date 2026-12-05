import { createServer } from "node:http";
import { buildBusyIcs } from "./busy-ics";

/** Serves /busy.ics (and a /broken.ics that 404s) for the API to fetch. */
export function serveFixtures(port: number) {
	const server = createServer((req, res) => {
		const path = new URL(req.url ?? "/", "http://x").pathname;
		if (path === "/busy.ics") return res.writeHead(200, { "Content-Type": "text/calendar" }).end(buildBusyIcs());
		if (path === "/not-a-calendar.html")
			return res.writeHead(200, { "Content-Type": "text/html" }).end("<html></html>");
		res.writeHead(404).end();
	});
	return new Promise<() => Promise<void>>((resolve) =>
		server.listen(port, "127.0.0.1", () => resolve(() => new Promise((r) => server.close(() => r())))),
	);
}

// `tsx e2e/fixtures/serve.ts` serves on 5199 for local dogfooding.
if (import.meta.url === `file://${process.argv[1]}`)
	serveFixtures(5199).then(() => console.log("fixtures on http://127.0.0.1:5199/busy.ics"));
