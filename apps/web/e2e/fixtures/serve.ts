import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildBusyIcs, buildTitledIcs } from "./busy-ics";

/** web-push only sends over https, so the fake push service gets a throwaway self-signed cert. */
function selfSignedCert() {
	const dir = mkdtempSync(join(tmpdir(), "mylife-e2e-"));
	const [key, cert] = [join(dir, "key.pem"), join(dir, "cert.pem")];
	const args = "req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 1 -subj /CN=127.0.0.1";
	execFileSync("openssl", [...args.split(" "), "-keyout", key, "-out", cert], { stdio: "ignore" });
	return { key: readFileSync(key), cert: readFileSync(cert) };
}

/**
 * http on `port`: /busy.ics (and a /broken.ics that 404s) for the API to fetch, and /pushes listing what the
 * fake push service got. https on `port - 1`: the fake push service, recording each POST /push/<device>.
 */
export function serveFixtures(port: number) {
	const pushes: { device: string; ttl?: string; vapid: boolean; bytes: number }[] = [];
	const push = createHttpsServer(selfSignedCert(), (req, res) => {
		const device = new URL(req.url ?? "/", "https://x").pathname.replace(/^\/push\//, "");
		let bytes = 0;
		req.on("data", (c: Buffer) => {
			bytes += c.length;
		});
		req.on("end", () => {
			pushes.push({
				device,
				ttl: req.headers.ttl as string | undefined,
				vapid: String(req.headers.authorization).startsWith("vapid "),
				bytes,
			});
			res.writeHead(201).end();
		});
	});
	const server = createServer((req, res) => {
		const path = new URL(req.url ?? "/", "http://x").pathname;
		if (path === "/busy.ics") return res.writeHead(200, { "Content-Type": "text/calendar" }).end(buildBusyIcs());
		if (path === "/work.ics") return res.writeHead(200, { "Content-Type": "text/calendar" }).end(buildTitledIcs());
		if (path === "/not-a-calendar.html")
			return res.writeHead(200, { "Content-Type": "text/html" }).end("<html></html>");
		if (path === "/menu.html")
			return res
				.writeHead(200, { "Content-Type": "text/html" })
				.end("<html><body><h1>Pepperoni pizza</h1><p>Energy</p><span>1,480</span> <span>kcal</span></body></html>");
		if (path === "/pushes")
			return res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(pushes));
		res.writeHead(404).end();
	});
	const close = (s: { close: (cb: () => void) => unknown }) => new Promise<void>((r) => s.close(() => r()));
	return Promise.all([
		new Promise<void>((r) => server.listen(port, "127.0.0.1", r)),
		new Promise<void>((r) => push.listen(port - 1, "127.0.0.1", r)),
	]).then(() => () => Promise.all([close(server), close(push)]).then(() => undefined));
}

// `tsx e2e/fixtures/serve.ts` serves on 5199 for local dogfooding.
if (import.meta.url === `file://${process.argv[1]}`)
	serveFixtures(5199).then(() => console.log("fixtures on http://127.0.0.1:5199/busy.ics"));
