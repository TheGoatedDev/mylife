import { createHash, randomBytes } from "node:crypto";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { beforeEach, describe, expect, it } from "vitest";
import { BASE, setupApp } from "@/test-utils";

type Ctx = Awaited<ReturnType<typeof setupApp>>;
type User = Ctx["owner"];
const REDIRECT = "http://127.0.0.1:9999/callback"; // loopback: http allowed
const b64url = (b: Buffer) => b.toString("base64url");

/** Runs the OAuth flow a real MCP client runs: DCR, authorize (signed in), consent, code → token. */
async function connect(ctx: Ctx, as: User, scope: string, accept = scope) {
	const reg = await ctx.app.request("/api/auth/oauth2/register", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			client_name: "Test agent",
			application_type: "native",
			redirect_uris: [REDIRECT],
			token_endpoint_auth_method: "none",
		}),
	});
	expect(reg.status, await reg.clone().text()).toBe(201);
	const { client_id } = (await reg.json()) as { client_id: string };

	const verifier = b64url(randomBytes(32));
	const challenge = b64url(createHash("sha256").update(verifier).digest());
	const q = new URLSearchParams({
		response_type: "code",
		client_id,
		redirect_uri: REDIRECT,
		scope,
		state: "s1",
		code_challenge: challenge,
		code_challenge_method: "S256",
		resource: `${BASE}/mcp`,
	});
	const authorize = await as.get(`/api/auth/oauth2/authorize?${q}`);
	const consentUrl = new URL(authorize.headers.get("location") ?? (await authorize.json()).url, BASE);
	expect(consentUrl.pathname).toBe("/oauth/consent");

	const consent = await as.post("/api/auth/oauth2/consent", {
		accept: true,
		scope: accept,
		oauth_query: consentUrl.search.slice(1),
	});
	const back = new URL((await consent.json()).url);
	const code = back.searchParams.get("code");
	expect(code, back.toString()).toBeTruthy();

	const token = await ctx.app.request("/api/auth/oauth2/token", {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({
			grant_type: "authorization_code",
			code: code as string,
			redirect_uri: REDIRECT,
			client_id,
			code_verifier: verifier,
			resource: `${BASE}/mcp`,
		}),
	});
	expect(token.status, await token.clone().text()).toBe(200);
	return { clientId: client_id, accessToken: ((await token.json()) as { access_token: string }).access_token };
}

/** An MCP client talking to the in-process app with a bearer token. */
async function mcpClient(ctx: Ctx, accessToken: string) {
	const client = new Client({ name: "test", version: "1.0.0" });
	const transport = new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), {
		fetch: async (url, init) => ctx.app.request(String(url), init as RequestInit),
		requestInit: { headers: { Authorization: `Bearer ${accessToken}` } },
	});
	await client.connect(transport);
	return client;
}
const textOf = (r: unknown) => (r as { content: { text: string }[] }).content.map((c) => c.text).join("\n");

describe("MCP", () => {
	let ctx: Ctx;
	beforeEach(async () => {
		ctx = await setupApp();
	});

	it("advertises how to authorize", async () => {
		const res = await ctx.app.request("/mcp", { method: "POST", body: "{}" });
		expect(res.status).toBe(401);
		expect(res.headers.get("www-authenticate")).toContain("resource_metadata=");
		// biome-ignore lint/suspicious/noExplicitAny: metadata asserted field by field
		const meta: any = await (await ctx.app.request("/.well-known/oauth-protected-resource/mcp")).json();
		expect(meta.resource).toBe(`${BASE}/mcp`);
		expect(meta.scopes_supported).toEqual(["mylife:read", "mylife:write"]);
		const issuer = new URL(meta.authorization_servers[0]);
		const as = await ctx.app.request(`/.well-known/oauth-authorization-server${issuer.pathname.replace(/\/$/, "")}`);
		expect(as.status).toBe(200);
		expect(((await as.json()) as { registration_endpoint: string }).registration_endpoint).toContain(
			"/oauth2/register",
		);
	});

	it("lists only the tools the granted scopes allow", async () => {
		const read = await mcpClient(
			ctx,
			(await connect(ctx, ctx.owner, "mylife:read mylife:write", "mylife:read")).accessToken,
		);
		const names = (await read.listTools()).tools.map((t) => t.name);
		expect(names).toContain("whats_next");
		expect(names).not.toContain("place_block");

		const write = await mcpClient(ctx, (await connect(ctx, ctx.owner, "mylife:read mylife:write")).accessToken);
		const tools = (await write.listTools()).tools;
		expect(tools.find((t) => t.name === "delete_rule")?.annotations?.destructiveHint).toBe(true);
		expect(tools.find((t) => t.name === "get_week")?.annotations?.readOnlyHint).toBe(true);
	});

	it("places a block with its companion and reads it back as the token's user only", async () => {
		const workout = (
			await (
				await ctx.owner.post("/v1/block-types", {
					name: "Workout",
					kind: "body",
					defaultDurationMin: 60,
					notify: true,
					notifyLeadMin: 5,
				})
			).json()
		).id;
		const shower = (
			await (
				await ctx.owner.post("/v1/block-types", {
					name: "Shower",
					kind: "care",
					defaultDurationMin: 15,
					notify: false,
					notifyLeadMin: 0,
				})
			).json()
		).id;
		await ctx.owner.post("/v1/rules", { type: "follows", blockTypeId: workout, followerTypeId: shower, gapMin: 0 });
		const owner = await mcpClient(ctx, (await connect(ctx, ctx.owner, "mylife:read mylife:write")).accessToken);

		const placed = textOf(
			await owner.callTool({ name: "place_block", arguments: { type: "workout", date: "2027-03-02", start: "07:00" } }),
		);
		expect(placed).toContain("Placed Workout Tue 2027-03-02 07:00–08:00");
		expect(placed).toContain("Shower Tue 2027-03-02 08:00–08:15");

		const week = textOf(await owner.callTool({ name: "get_week", arguments: { date: "2027-03-04" } }));
		expect(week).toContain("Week of 2027-03-01");
		expect(week).toMatch(/07:00–08:00 Workout/);

		const other = await mcpClient(ctx, (await connect(ctx, ctx.other, "mylife:read")).accessToken);
		expect(textOf(await other.callTool({ name: "get_week", arguments: { date: "2027-03-04" } }))).not.toContain(
			"Workout",
		);
	});

	it("reports API errors as tool errors", async () => {
		const owner = await mcpClient(ctx, (await connect(ctx, ctx.owner, "mylife:read mylife:write")).accessToken);
		const r = await owner.callTool({
			name: "place_block",
			arguments: { type: "Nope", date: "2027-03-02", start: "07:00" },
		});
		expect(r.isError).toBe(true);
		expect(textOf(r)).toContain('No block type "Nope"');
	});

	it("plans and accepts a week through the planHash", async () => {
		const bike = (
			await (
				await ctx.owner.post("/v1/block-types", {
					name: "Bike",
					kind: "body",
					defaultDurationMin: 60,
					notify: true,
					notifyLeadMin: 5,
				})
			).json()
		).id;
		await ctx.owner.post("/v1/rules", {
			type: "quota",
			blockTypeId: bike,
			amount: 2,
			unit: "blocks",
			period: "week",
			priority: 1,
		});
		const owner = await mcpClient(ctx, (await connect(ctx, ctx.owner, "mylife:read mylife:write")).accessToken);
		const preview = textOf(await owner.callTool({ name: "plan_week", arguments: { date: "2027-03-01" } }));
		const hash = preview.match(/planHash: (\S+)/)?.[1];
		expect(preview).toContain("2 blocks");
		const stale = await owner.callTool({ name: "accept_plan", arguments: { date: "2027-03-01", planHash: "stale" } });
		expect(stale.isError).toBe(true);
		expect(
			textOf(await owner.callTool({ name: "accept_plan", arguments: { date: "2027-03-01", planHash: hash } })),
		).toContain("2 blocks placed");
	});

	it("adds a rule using block type names", async () => {
		await ctx.owner.post("/v1/block-types", {
			name: "Bike",
			kind: "body",
			defaultDurationMin: 60,
			notify: true,
			notifyLeadMin: 5,
		});
		await ctx.owner.post("/v1/block-types", {
			name: "Project work",
			kind: "mind",
			defaultDurationMin: 120,
			notify: true,
			notifyLeadMin: 5,
		});
		const owner = await mcpClient(ctx, (await connect(ctx, ctx.owner, "mylife:read mylife:write")).accessToken);
		await owner.callTool({
			name: "add_rule",
			arguments: { rule: { type: "overlap-allow", a: "Bike", b: "Project work", full: true } },
		});
		expect(textOf(await owner.callTool({ name: "list_rules", arguments: {} }))).toContain(
			'"a":"Bike","b":"Project work"',
		);
	});

	it("stops a client once its consent is revoked", async () => {
		const { clientId, accessToken } = await connect(ctx, ctx.owner, "mylife:read");
		const before = await mcpClient(ctx, accessToken);
		expect(textOf(await before.callTool({ name: "whats_next", arguments: {} }))).toContain("Now:");
		const listed = (await (await ctx.owner.get("/v1/oauth/clients")).json()).data;
		expect(listed).toEqual([expect.objectContaining({ clientId, name: "Test agent", scopes: ["mylife:read"] })]);
		expect((await ctx.other.del(`/v1/oauth/clients/${clientId}`)).status).toBe(404);
		expect((await ctx.owner.del(`/v1/oauth/clients/${clientId}`)).status).toBe(204);
		await expect(before.callTool({ name: "whats_next", arguments: {} })).rejects.toThrow();
		expect((await (await ctx.owner.get("/v1/oauth/clients")).json()).data).toEqual([]);
	});

	it("adds, moves and deletes events, shows them in the week, and fixes clashes", async () => {
		const bike = (
			await (
				await ctx.owner.post("/v1/block-types", {
					name: "Bike",
					kind: "body",
					defaultDurationMin: 60,
					notify: true,
					notifyLeadMin: 5,
				})
			).json()
		).id;
		await ctx.owner.post("/v1/rules", {
			type: "quota",
			blockTypeId: bike,
			amount: 1,
			unit: "blocks",
			period: "week",
			priority: 1,
		});
		const owner = await mcpClient(ctx, (await connect(ctx, ctx.owner, "mylife:read mylife:write")).accessToken);
		const rest = textOf(await owner.callTool({ name: "plan_week", arguments: { date: "2027-03-01" } }));
		const restHash = rest.match(/planHash: (\S+)/)?.[1];
		await owner.callTool({ name: "accept_plan", arguments: { date: "2027-03-01", planHash: restHash } });
		const placed = textOf(await owner.callTool({ name: "get_week", arguments: { date: "2027-03-01" } }));
		const [, start, end] = placed.match(/(\d\d:\d\d)–(\d\d:\d\d) Bike \(planned\)/) ?? [];

		const added = textOf(
			await owner.callTool({
				name: "add_event",
				arguments: { title: "Dentist", date: "2027-03-01", start, minutes: 60 },
			}),
		);
		expect(added).toContain(`Added event Dentist Mon 2027-03-01 ${start}–${end}`);
		expect(added).toContain(`Bike Mon 2027-03-01 ${start}–${end} overlaps Dentist (planned, can move)`);
		const id = added.match(/\(id (\S+)\)/)?.[1];

		const week = textOf(await owner.callTool({ name: "get_week", arguments: { date: "2027-03-03" } }));
		expect(week).toContain(`${start}–${end} Dentist (event, id ${id})`);
		expect(week).toContain('Clashes (plan_week with mode "clashes" moves the planned ones):');

		const fix = textOf(await owner.callTool({ name: "plan_week", arguments: { date: "2027-03-01", mode: "clashes" } }));
		expect(fix).toContain("Proposal (clashes)");
		const hash = fix.match(/planHash: (\S+)/)?.[1];
		expect(
			textOf(
				await owner.callTool({
					name: "accept_plan",
					arguments: { date: "2027-03-01", planHash: hash, mode: "clashes" },
				}),
			),
		).toContain("1 blocks placed, 1 replaced");

		const moved = textOf(
			await owner.callTool({ name: "move_event", arguments: { id, start: "06:00", remind: false } }),
		);
		expect(moved).toMatch(/^Event Dentist now Mon 2027-03-01 06:00–07:00 \(no reminder\)/);
		expect(textOf(await owner.callTool({ name: "delete_event", arguments: { id } }))).toBe(`Deleted event ${id}.`);

		const read = await mcpClient(ctx, (await connect(ctx, ctx.owner, "mylife:read")).accessToken);
		expect((await read.listTools()).tools.map((t) => t.name)).not.toContain("add_event");
	});

	it("moves a block (it used to look the block up over a range the API refuses)", async () => {
		const type = (
			await (
				await ctx.owner.post("/v1/block-types", {
					name: "Walk",
					kind: "body",
					defaultDurationMin: 30,
					notify: false,
					notifyLeadMin: 0,
				})
			).json()
		).id;
		const b = await (
			await ctx.owner.post("/v1/blocks", {
				blockTypeId: type,
				startsAt: `${new Date(Date.now() + 86_400_000).toISOString().slice(0, 11)}09:00:00.000Z`,
				endsAt: `${new Date(Date.now() + 86_400_000).toISOString().slice(0, 11)}09:30:00.000Z`,
			})
		).json();
		const owner = await mcpClient(ctx, (await connect(ctx, ctx.owner, "mylife:read mylife:write")).accessToken);
		const r = await owner.callTool({ name: "move_block", arguments: { id: b.id, start: "10:00" } });
		expect(textOf(r)).toMatch(/^Moved to/);
	});

	it("lists and manages connected calendars", async () => {
		const owner = await mcpClient(ctx, (await connect(ctx, ctx.owner, "mylife:read mylife:write")).accessToken);
		expect(textOf(await owner.callTool({ name: "get_calendar_feeds", arguments: {} }))).toContain(
			"No calendars connected.",
		);
		const bad = await owner.callTool({ name: "remove_calendar", arguments: { id: "nope" } });
		expect(bad.isError).toBe(true);
		expect(textOf(bad)).toContain("Calendar not found");
		const names = (await owner.listTools()).tools.map((t) => t.name);
		expect(names).toEqual(
			expect.arrayContaining(["add_calendar", "rename_calendar", "refresh_calendar", "remove_calendar"]),
		);
		expect(names.some((n) => n.includes("proton"))).toBe(false);
	});

	it("completes a workout, adds a reward and redeems it", async () => {
		const owner = await mcpClient(ctx, (await connect(ctx, ctx.owner, "mylife:read mylife:write")).accessToken);
		await owner.callTool({ name: "add_block_type", arguments: { name: "Hike", kind: "body", kcalPerHour: 500 } });
		const types = (await (await ctx.owner.get("/v1/block-types")).json()).data;
		const hike = types.find((t: { name: string }) => t.name === "Hike");
		expect(hike.kcalPerHour).toBe(500);
		const start = new Date(Date.now() - 3 * 3_600_000);
		start.setUTCMinutes(0, 0, 0);
		const b = await (
			await ctx.owner.post("/v1/blocks", {
				blockTypeId: hike.id,
				startsAt: start.toISOString(),
				endsAt: new Date(start.getTime() + 2 * 3_600_000).toISOString(),
			})
		).json();

		expect(textOf(await owner.callTool({ name: "complete_block", arguments: { id: b.id } }))).toContain(
			"earned 1000 kcal. Balance 1000 kcal.",
		);
		expect(textOf(await owner.callTool({ name: "add_reward", arguments: { name: "Curry", kcal: 900 } }))).toContain(
			"costs 900 kcal",
		);
		const menu = textOf(await owner.callTool({ name: "get_rewards", arguments: {} }));
		expect(menu).toContain("Balance: 1000 kcal");
		expect(menu).toMatch(/- Curry: 900 kcal \(id /);
		expect(textOf(await owner.callTool({ name: "redeem_reward", arguments: { reward: "curry" } }))).toBe(
			"Redeemed Curry for 900 kcal. Balance 100 kcal.",
		);
		const again = await owner.callTool({ name: "redeem_reward", arguments: { reward: "Curry" } });
		expect(again.isError).toBe(true);
		expect(textOf(await owner.callTool({ name: "uncomplete_block", arguments: { id: b.id } }))).not.toContain(
			"no longer done",
		);
	});
});
