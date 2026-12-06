import type { McpServer } from "@modelcontextprotocol/server";
import type { McpScope } from "@mylife/auth/server";
import { instantAt, localDay } from "@mylife/scheduler";
import { event } from "@mylife/telemetry";
import { z } from "zod";

/** Calls a REST route as the token's user. Returns the parsed JSON body (undefined for 204), or throws its problem text. */
export type Api = <T = unknown>(method: string, path: string, body?: unknown) => Promise<T>;

type BlockType = {
	id: string;
	name: string;
	kind: string;
	defaultDurationMin: number;
	notify: boolean;
	notifyLeadMin: number;
	kcalPerHour?: number | null;
};
type Block = {
	id: string;
	blockTypeId: string;
	startsAt: string;
	endsAt: string;
	pinned: boolean;
	source: string;
	doneAt?: string | null;
	kcal?: number | null;
};
type Reward = { id: string; name: string; kcal: number; price: number };
type Redemption = {
	id: string;
	name: string;
	price: number;
	emailStatus: "sent" | "failed" | "off";
	createdAt: string;
};
type Balance = { earned: number; spent: number; balance: number };
type Busy = { startsAt: string; endsAt: string; allDay: boolean; title?: string };
type Event = { id: string; title: string; startsAt: string; endsAt: string; remind: boolean };
type Clash = { blockId: string; fixable: boolean; with: { kind: "event" | "busy"; title?: string } };
type Violation = { message: string };
type Rule = { id: string; params: Record<string, unknown> };
type Settings = { timezone: string };
type Plan = {
	week: string;
	mode: "rest" | "clashes";
	planHash: string;
	proposed: { blockTypeId: string; startsAt: string; endsAt: string; stacked: boolean }[];
	removed: string[];
	unfit: { message: string }[];
};

const DAY = 86_400_000;
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:MM, 24-hour");
const planMode = z
	.enum(["rest", "clashes"])
	.optional()
	.describe(
		'"rest" (default): replan every future planned block. "clashes": move only blocks over events or busy time',
	);
const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
// Rule fields that hold block type ids (the API's names); tools accept a type name in their place.
const TYPE_FIELDS = ["blockTypeId", "followerTypeId", "precederTypeId", "a", "b", "containerTypeId"] as const;

/** Registers the tools a token's scopes allow: read tools need `mylife:read`, change tools `mylife:write`. */
export function registerTools(server: McpServer, api: Api, scopes: ReadonlySet<McpScope>) {
	const types = () => api<{ data: BlockType[] }>("GET", "/v1/block-types").then((r) => r.data);
	const tz = () => api<Settings>("GET", "/v1/settings").then((s) => s.timezone);
	const nameOf = (list: BlockType[], id: string) =>
		list.find((t) => t.id === id)?.name ?? (id === "busy" ? "busy" : id);
	function typeId(list: BlockType[], nameOrId: string) {
		if (nameOrId === "busy") return nameOrId;
		const t = list.find((x) => x.id === nameOrId || x.name.toLowerCase() === nameOrId.toLowerCase());
		if (!t) throw new Error(`No block type "${nameOrId}". Types: ${list.map((x) => x.name).join(", ")}`);
		return t.id;
	}
	const when = (iso: string, zone: string) => {
		const d = new Date(iso);
		const l = localDay(d, zone);
		const hm = `${String(Math.floor(l.min / 60)).padStart(2, "0")}:${String(l.min % 60).padStart(2, "0")}`;
		return { date: l.date, day: l.day, hm, label: `${l.day[0]?.toUpperCase()}${l.day.slice(1)} ${l.date} ${hm}` };
	};
	const span = (s: { startsAt: string; endsAt: string }, zone: string) =>
		`${when(s.startsAt, zone).label}–${when(s.endsAt, zone).hm}`;
	const mondayOf = (d: string) => {
		const t = Date.parse(`${d}T00:00:00Z`);
		return new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10);
	};
	const weekRange = (monday: string, zone: string) => ({
		from: instantAt(monday, 0, zone).toISOString(),
		to: instantAt(
			new Date(Date.parse(`${monday}T00:00:00Z`) + 7 * DAY).toISOString().slice(0, 10),
			0,
			zone,
		).toISOString(),
	});
	const resolveRule = (list: BlockType[], params: Record<string, unknown>) => {
		const out: Record<string, unknown> = { ...params };
		for (const k of TYPE_FIELDS) if (typeof out[k] === "string") out[k] = typeId(list, out[k] as string);
		if (Array.isArray(out.cutBy)) out.cutBy = out.cutBy.map((n) => typeId(list, String(n)));
		return out;
	};
	const ruleText = (list: BlockType[], r: Rule) => {
		const named: Record<string, unknown> = { ...r.params };
		for (const k of TYPE_FIELDS) if (typeof named[k] === "string") named[k] = nameOf(list, named[k] as string);
		if (Array.isArray(named.cutBy)) named.cutBy = named.cutBy.map((id) => nameOf(list, String(id)));
		return `- ${r.id}: ${JSON.stringify(named)}`;
	};

	type Hints = { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean };
	function tool<S extends z.ZodRawShape>(
		name: string,
		scope: McpScope,
		description: string,
		shape: S,
		annotations: Hints,
		run: (args: z.infer<z.ZodObject<S>>) => Promise<string>,
	) {
		if (!scopes.has(scope)) return;
		server.registerTool(
			name,
			{ description, inputSchema: z.object(shape), annotations: { readOnlyHint: false, ...annotations } },
			async (args: z.infer<z.ZodObject<S>>) => {
				event.set({ "app.mcp.tool": name });
				try {
					return text(await run(args));
				} catch (e) {
					return { ...text(e instanceof Error ? e.message : String(e)), isError: true };
				}
			},
		);
	}
	const read = { readOnlyHint: true };

	// --- Read ---
	tool(
		"whats_next",
		"mylife:read",
		"The blocks and events happening now (if any) and the next few, in the owner's local time. Also gives today's date.",
		{
			count: z.number().int().min(1).max(10).optional(),
		},
		read,
		async ({ count = 3 }) => {
			const [list, zone] = await Promise.all([types(), tz()]);
			const now = new Date();
			const to = new Date(now.getTime() + 7 * DAY).toISOString();
			const q = `?from=${new Date(now.getTime() - DAY).toISOString()}&to=${to}`;
			const [blocks, events] = await Promise.all([
				api<{ data: Block[] }>("GET", `/v1/blocks${q}`).then((r) => r.data),
				api<{ data: Event[] }>("GET", `/v1/events${q}`).then((r) => r.data),
			]);
			const items = [
				...blocks.map((b) => ({ ...b, name: nameOf(list, b.blockTypeId) })),
				...events.map((e) => ({ ...e, name: `${e.title} (event)` })),
			].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
			const current = items.filter(
				(b) => Date.parse(b.startsAt) <= now.getTime() && now.getTime() < Date.parse(b.endsAt),
			);
			const next = items.filter((b) => Date.parse(b.startsAt) > now.getTime()).slice(0, count);
			const line = (b: (typeof items)[number]) => `- ${b.name} ${span(b, zone)} (id ${b.id})`;
			return [
				`Now: ${when(now.toISOString(), zone).label} (${zone})`,
				current.length ? `Happening now:\n${current.map(line).join("\n")}` : "Nothing happening now.",
				next.length ? `Next:\n${next.map(line).join("\n")}` : "Nothing planned in the next 7 days.",
			].join("\n");
		},
	);

	tool(
		"get_week",
		"mylife:read",
		"Blocks, one-off events, busy time (from connected calendars), rule warnings and clashes for one week, by day.",
		{
			date: date.optional().describe("Any day in the week; default today"),
		},
		read,
		async ({ date: day }) => {
			const [list, zone] = await Promise.all([types(), tz()]);
			const monday = mondayOf(day ?? when(new Date().toISOString(), zone).date);
			const { from, to } = weekRange(monday, zone);
			const q = `?from=${from}&to=${to}`;
			const [blocks, busy, events, warnings, clashes] = await Promise.all([
				api<{ data: Block[] }>("GET", `/v1/blocks${q}`).then((r) => r.data),
				api<{ data: Busy[] }>("GET", `/v1/busy-events${q}`).then((r) => r.data),
				api<{ data: Event[] }>("GET", `/v1/events${q}`).then((r) => r.data),
				api<{ data: Violation[] }>("GET", `/v1/rule-violations${q}`).then((r) => r.data),
				api<{ data: Clash[] }>("GET", `/v1/clashes${q}`).then((r) => r.data),
			]);
			const lines = [`Week of ${monday} (${zone})`];
			for (let i = 0; i < 7; i++) {
				const d = new Date(Date.parse(`${monday}T00:00:00Z`) + i * DAY).toISOString().slice(0, 10);
				const items = [
					...blocks
						.filter((b) => when(b.startsAt, zone).date === d)
						.map((b) => ({
							at: b.startsAt,
							t: `${when(b.startsAt, zone).hm}–${when(b.endsAt, zone).hm} ${nameOf(list, b.blockTypeId)}${b.doneAt ? ` (done, ${b.kcal ?? 0} kcal)` : b.pinned ? "" : " (planned)"} (id ${b.id})`,
						})),
					...busy
						.filter((b) => when(b.startsAt, zone).date === d)
						.map((b) => ({
							at: b.startsAt,
							t: b.allDay
								? `all day: ${b.title ?? "busy"}`
								: `${when(b.startsAt, zone).hm}–${when(b.endsAt, zone).hm} ${b.title ? `${b.title} (busy)` : "busy"}`,
						})),
					...events
						.filter((e) => when(e.startsAt, zone).date === d)
						.map((e) => ({
							at: e.startsAt,
							t: `${when(e.startsAt, zone).hm}–${when(e.endsAt, zone).hm} ${e.title} (event, id ${e.id})`,
						})),
				].sort((a, b) => a.at.localeCompare(b.at));
				const head = when(instantAt(d, 12 * 60, zone).toISOString(), zone);
				lines.push(
					`${head.day[0]?.toUpperCase()}${head.day.slice(1)} ${d}:`,
					...(items.length ? items.map((x) => `  ${x.t}`) : ["  (empty)"]),
				);
			}
			if (warnings.length) lines.push("Warnings:", ...warnings.map((w) => `- ${w.message}`));
			if (clashes.length) lines.push(...clashLines(clashes, blocks, list, zone));
			return lines.join("\n");
		},
	);

	tool(
		"get_rewards",
		"mylife:read",
		"The kcal balance (earned by done workouts, spent on takeaways), the reward menu with prices, and recent redemptions.",
		{},
		read,
		async () => {
			const [b, menu, history] = await Promise.all([
				api<Balance>("GET", "/v1/rewards/balance"),
				api<{ data: Reward[] }>("GET", "/v1/rewards"),
				api<{ data: Redemption[] }>("GET", "/v1/redemptions"),
			]);
			const lines = [
				`Balance: ${b.balance} kcal (earned ${b.earned}, spent ${b.spent}).`,
				"Menu:",
				...(menu.data.length
					? menu.data.map(
							(r) => `- ${r.name}: ${r.price} kcal${r.price <= b.balance ? "" : " (not enough yet)"} (id ${r.id})`,
						)
					: ["- empty"]),
				"Recent redemptions:",
				...(history.data.length
					? history.data.slice(0, 5).map((h) => `- ${h.createdAt.slice(0, 10)} ${h.name} −${h.price} kcal`)
					: ["- none"]),
			];
			return lines.join("\n");
		},
	);

	tool(
		"list_block_types",
		"mylife:read",
		"Block types with their default length and reminder settings.",
		{},
		read,
		async () =>
			(await types())
				.map(
					(t) =>
						`- ${t.name} (${t.kind}, ${t.defaultDurationMin} min, ${t.notify ? `remind ${t.notifyLeadMin} min before` : "no reminder"}) id ${t.id}`,
				)
				.join("\n") || "No block types yet.",
	);

	tool("list_rules", "mylife:read", "Planning rules, with block type names in place of ids.", {}, read, async () => {
		const [list, rules] = await Promise.all([types(), api<{ data: Rule[] }>("GET", "/v1/rules").then((r) => r.data)]);
		return rules.map((r) => ruleText(list, r)).join("\n") || "No rules yet.";
	});

	tool("get_settings", "mylife:read", "Timezone and awake hours.", {}, read, async () =>
		JSON.stringify(await api("GET", "/v1/settings")),
	);

	tool(
		"get_calendar_feeds",
		"mylife:read",
		"Calendars MyLife² reads busy time from (with ids and status), and the MyLife² feed link (out).",
		{},
		read,
		async () => {
			const [feedsIn, feedOut] = await Promise.all([
				api<{ data: { id: string; name: string }[] }>("GET", "/v1/calendar-feeds").then((r) => r.data),
				api("GET", "/v1/calendar-out"),
			]);
			return [
				feedsIn.length ? "Calendars in:" : "No calendars connected.",
				...feedsIn.map((f) => `- ${JSON.stringify(f)}`),
				`MyLife² feed link: ${JSON.stringify(feedOut)}`,
			].join("\n");
		},
	);

	tool(
		"plan_week",
		"mylife:read",
		"Preview the planner's proposal for a week (this week: from now on). Changes nothing; pass its planHash and mode to accept_plan.",
		{
			date: date.optional().describe("Any day in the week; default today"),
			mode: planMode,
		},
		read,
		async ({ date: day, mode = "rest" }) => {
			const [list, zone] = await Promise.all([types(), tz()]);
			const week = mondayOf(day ?? when(new Date().toISOString(), zone).date);
			const p = await api<Plan>("POST", "/v1/plans/preview", { week, mode });
			return [
				`Proposal (${p.mode}) for the week of ${p.week}: ${p.proposed.length} blocks, ${p.removed.length} planned blocks replaced.`,
				...p.proposed.map((b) => `- ${nameOf(list, b.blockTypeId)} ${span(b, zone)}${b.stacked ? " (stacked)" : ""}`),
				...(p.unfit.length ? ["Didn't fit:", ...p.unfit.map((u) => `- ${u.message}`)] : []),
				`planHash: ${p.planHash}`,
			].join("\n");
		},
	);

	// --- Write ---
	tool(
		"place_block",
		"mylife:write",
		"Put a block on the calendar (pinned). Rules add companions (e.g. Shower after Workout). Returns any rule warnings.",
		{
			type: z.string().describe("Block type name"),
			date,
			start: time,
			minutes: z.number().int().min(15).max(720).optional().describe("Length; default the type's default"),
		},
		{},
		async (a) => {
			const [list, zone] = await Promise.all([types(), tz()]);
			const id = typeId(list, a.type);
			const len = a.minutes ?? list.find((t) => t.id === id)?.defaultDurationMin ?? 60;
			const [h, m] = a.start.split(":").map(Number) as [number, number];
			const startsAt = instantAt(a.date, h * 60 + m, zone);
			const b = await api<Block>("POST", "/v1/blocks", {
				blockTypeId: id,
				startsAt: startsAt.toISOString(),
				endsAt: new Date(startsAt.getTime() + len * 60_000).toISOString(),
			});
			return `Placed ${nameOf(list, id)} ${span(b, zone)} (id ${b.id}).${await around(b, list, zone)}`;
		},
	);

	tool(
		"move_block",
		"mylife:write",
		"Move or resize a block, or change its type. Unset fields stay as they are.",
		{
			id: z.string(),
			date: date.optional(),
			start: time.optional(),
			minutes: z.number().int().min(15).max(720).optional(),
			type: z.string().optional(),
		},
		{ idempotentHint: true },
		async (a) => {
			const [list, zone] = await Promise.all([types(), tz()]);
			const b = await api<Block>("GET", `/v1/blocks/${a.id}`);
			const was = when(b.startsAt, zone);
			const [h, m] = (a.start ?? was.hm).split(":").map(Number) as [number, number];
			const startsAt = instantAt(a.date ?? was.date, h * 60 + m, zone);
			const len = a.minutes ?? (Date.parse(b.endsAt) - Date.parse(b.startsAt)) / 60_000;
			const moved = await api<Block>("PATCH", `/v1/blocks/${a.id}`, {
				...(a.type && { blockTypeId: typeId(list, a.type) }),
				startsAt: startsAt.toISOString(),
				endsAt: new Date(startsAt.getTime() + len * 60_000).toISOString(),
			});
			return `Moved to ${span(moved, zone)}.${await around(moved, list, zone)}`;
		},
	);

	tool(
		"delete_block",
		"mylife:write",
		"Remove a block.",
		{ id: z.string() },
		{ destructiveHint: true, idempotentHint: true },
		async ({ id }) => {
			await api("DELETE", `/v1/blocks/${id}`);
			return `Deleted block ${id}.`;
		},
	);

	tool(
		"complete_block",
		"mylife:write",
		"Mark a started block done (a workout happened) to earn kcal for rewards. kcal defaults to the type's kcal-per-hour rate × the block's length. Done blocks are locked until uncompleted.",
		{ id: z.string(), kcal: z.number().int().min(0).max(5000).optional() },
		{ idempotentHint: true },
		async ({ id, kcal }) => {
			const [list, zone] = await Promise.all([types(), tz()]);
			const b = await api<Block>("GET", `/v1/blocks/${id}`);
			const rate = list.find((t) => t.id === b.blockTypeId)?.kcalPerHour ?? 0;
			const earn = kcal ?? Math.round((rate * (Date.parse(b.endsAt) - Date.parse(b.startsAt))) / 3_600_000);
			await api("POST", `/v1/blocks/${id}/done`, { kcal: earn });
			const { balance } = await api<Balance>("GET", "/v1/rewards/balance");
			return `Done: ${nameOf(list, b.blockTypeId)} ${span(b, zone)} earned ${earn} kcal. Balance ${balance} kcal.`;
		},
	);

	tool(
		"uncomplete_block",
		"mylife:write",
		"Un-mark a done block and take its kcal back. Refused if that kcal is already spent.",
		{ id: z.string() },
		{ idempotentHint: true },
		async ({ id }) => {
			const b = await api<Block>("DELETE", `/v1/blocks/${id}/done`);
			const { balance } = await api<Balance>("GET", "/v1/rewards/balance");
			return `Block ${b.id} is no longer done. Balance ${balance} kcal.`;
		},
	);

	tool(
		"add_reward",
		"mylife:write",
		"Add a takeaway to the reward menu with its meal kcal (look the meal's kcal up on the restaurant's menu first). Its price is kcal × the owner's multiplier.",
		{ name: z.string().min(1).max(60), kcal: z.number().int().min(1).max(10_000), url: z.url().optional() },
		{},
		async (a) => {
			const r = await api<Reward>("POST", "/v1/rewards", a);
			return `Added ${r.name}: costs ${r.price} kcal (id ${r.id}).`;
		},
	);

	tool(
		"redeem_reward",
		"mylife:write",
		"Spend kcal on a reward (by name or id). Refused when the balance is short. Emails the owner, cc'ing their list.",
		{ reward: z.string() },
		{},
		async ({ reward }) => {
			const menu = (await api<{ data: Reward[] }>("GET", "/v1/rewards")).data;
			const r = menu.find((x) => x.id === reward || x.name.toLowerCase() === reward.toLowerCase());
			if (!r) throw new Error(`No reward "${reward}". Menu: ${menu.map((x) => x.name).join(", ") || "empty"}`);
			const red = await api<Redemption>("POST", `/v1/rewards/${r.id}/redeem`, {});
			const { balance } = await api<Balance>("GET", "/v1/rewards/balance");
			const mail = { sent: " Email sent.", failed: " The email didn't send.", off: "" }[red.emailStatus];
			return `Redeemed ${red.name} for ${red.price} kcal. Balance ${balance} kcal.${mail}`;
		},
	);

	tool(
		"accept_plan",
		"mylife:write",
		"Accept the proposal from plan_week: replaces the week's future planned (unpinned) blocks. Fails if anything changed since the preview.",
		{
			date: date.describe("Any day in the week given to plan_week"),
			planHash: z.string(),
			mode: planMode.describe("The mode given to plan_week"),
		},
		{ destructiveHint: true },
		async ({ date: day, planHash, mode = "rest" }) => {
			const r = await api<{ placed: number; removed: number }>("POST", "/v1/plans/accept", {
				week: mondayOf(day),
				mode,
				planHash,
			});
			return `Plan accepted: ${r.placed} blocks placed, ${r.removed} replaced.`;
		},
	);

	tool(
		"add_event",
		"mylife:write",
		'Add a one-off event ("Dentist"): fixed busy time the planner works around. No block type, no rules. Returns blocks it clashes with.',
		{
			title: z.string().min(1).max(80),
			date,
			start: time,
			minutes: z.number().int().min(15).max(1440).optional().describe("Length; default 60"),
			remind: z.boolean().optional().describe("Push 10 minutes before; default true"),
		},
		{},
		async (a) => {
			const [list, zone] = await Promise.all([types(), tz()]);
			const [h, m] = a.start.split(":").map(Number) as [number, number];
			const startsAt = instantAt(a.date, h * 60 + m, zone);
			const e = await api<Event>("POST", "/v1/events", {
				title: a.title,
				remind: a.remind ?? true,
				startsAt: startsAt.toISOString(),
				endsAt: new Date(startsAt.getTime() + (a.minutes ?? 60) * 60_000).toISOString(),
			});
			return `Added event ${e.title} ${span(e, zone)} (id ${e.id}).${await clashNote(e, list, zone)}`;
		},
	);
	tool(
		"move_event",
		"mylife:write",
		"Rename, move or resize an event, or turn its reminder on or off. Unset fields stay as they are.",
		{
			id: z.string(),
			title: z.string().min(1).max(80).optional(),
			date: date.optional(),
			start: time.optional(),
			minutes: z.number().int().min(15).max(1440).optional(),
			remind: z.boolean().optional(),
		},
		{ idempotentHint: true },
		async (a) => {
			const [list, zone] = await Promise.all([types(), tz()]);
			const e = await api<Event>("GET", `/v1/events/${a.id}`);
			const was = when(e.startsAt, zone);
			const [h, m] = (a.start ?? was.hm).split(":").map(Number) as [number, number];
			const startsAt = instantAt(a.date ?? was.date, h * 60 + m, zone);
			const len = a.minutes ?? (Date.parse(e.endsAt) - Date.parse(e.startsAt)) / 60_000;
			const moved = await api<Event>("PATCH", `/v1/events/${a.id}`, {
				...(a.title && { title: a.title }),
				...(a.remind !== undefined && { remind: a.remind }),
				startsAt: startsAt.toISOString(),
				endsAt: new Date(startsAt.getTime() + len * 60_000).toISOString(),
			});
			return `Event ${moved.title} now ${span(moved, zone)}${moved.remind ? "" : " (no reminder)"}.${await clashNote(moved, list, zone)}`;
		},
	);
	tool(
		"delete_event",
		"mylife:write",
		"Remove a one-off event.",
		{ id: z.string() },
		{ destructiveHint: true, idempotentHint: true },
		async ({ id }) => {
			await api("DELETE", `/v1/events/${id}`);
			return `Deleted event ${id}.`;
		},
	);

	const ruleShape = {
		rule: z
			.record(z.string(), z.unknown())
			.describe(
				'Rule params as in list_rules, with block type names allowed in place of ids, e.g. {"type":"follows","blockTypeId":"Workout","followerTypeId":"Shower","gapMin":0}',
			),
	};
	tool("add_rule", "mylife:write", "Add a planning rule.", ruleShape, {}, async ({ rule }) => {
		const list = await types();
		const r = await api<Rule>("POST", "/v1/rules", resolveRule(list, rule));
		return `Added rule ${r.id}.`;
	});
	tool(
		"update_rule",
		"mylife:write",
		"Replace a rule's params.",
		{ id: z.string(), ...ruleShape },
		{ idempotentHint: true },
		async ({ id, rule }) => {
			const list = await types();
			await api("PUT", `/v1/rules/${id}`, resolveRule(list, rule));
			return `Updated rule ${id}.`;
		},
	);
	tool(
		"delete_rule",
		"mylife:write",
		"Remove a rule.",
		{ id: z.string() },
		{ destructiveHint: true, idempotentHint: true },
		async ({ id }) => {
			await api("DELETE", `/v1/rules/${id}`);
			return `Deleted rule ${id}.`;
		},
	);

	const typeFields = {
		kind: z.enum(["body", "mind", "care"]).optional(),
		defaultDurationMin: z.number().int().min(15).max(720).optional(),
		notify: z.boolean().optional(),
		notifyLeadMin: z.number().int().min(0).max(120).optional(),
		kcalPerHour: z
			.number()
			.int()
			.min(1)
			.max(3000)
			.nullable()
			.optional()
			.describe("kcal burned per hour; prefills what a done block earns. null: earns nothing"),
	};
	tool(
		"add_block_type",
		"mylife:write",
		"Add a block type.",
		{ name: z.string().min(1).max(40), ...typeFields },
		{},
		async (a) => {
			const t = await api<BlockType>("POST", "/v1/block-types", {
				kind: "mind",
				defaultDurationMin: 60,
				notify: true,
				notifyLeadMin: 5,
				...a,
			});
			return `Added block type ${t.name} (id ${t.id}).`;
		},
	);
	tool(
		"update_block_type",
		"mylife:write",
		"Change a block type (by name or id).",
		{
			type: z.string(),
			name: z.string().min(1).max(40).optional(),
			...typeFields,
		},
		{ idempotentHint: true },
		async ({ type, ...patch }) => {
			const id = typeId(await types(), type);
			const t = await api<BlockType>("PATCH", `/v1/block-types/${id}`, patch);
			return `Updated ${t.name}.`;
		},
	);
	tool(
		"delete_block_type",
		"mylife:write",
		"Remove a block type (by name or id). Fails while blocks or rules use it.",
		{ type: z.string() },
		{ destructiveHint: true },
		async ({ type }) => {
			const id = typeId(await types(), type);
			await api("DELETE", `/v1/block-types/${id}`);
			return `Deleted block type ${type}.`;
		},
	);

	tool(
		"add_calendar",
		"mylife:write",
		"Connect a calendar by its iCal (.ics) link from any provider (Proton, Google, Outlook, iCloud…). It is fetched first; its busy time then counts for planning.",
		{ name: z.string().min(1).max(40).describe('e.g. "Work"'), url: z.url() },
		{},
		async (a) => `Calendar added: ${JSON.stringify(await api("POST", "/v1/calendar-feeds", a))}`,
	);
	tool(
		"rename_calendar",
		"mylife:write",
		"Rename a connected calendar (ids from get_calendar_feeds).",
		{ id: z.string(), name: z.string().min(1).max(40) },
		{ idempotentHint: true },
		async ({ id, name }) => `Renamed: ${JSON.stringify(await api("PATCH", `/v1/calendar-feeds/${id}`, { name }))}`,
	);
	tool(
		"refresh_calendar",
		"mylife:write",
		"Fetch a connected calendar now.",
		{ id: z.string() },
		{ idempotentHint: true },
		async ({ id }) => `Refreshed: ${JSON.stringify(await api("POST", `/v1/calendar-feeds/${id}/refresh`))}`,
	);
	tool(
		"remove_calendar",
		"mylife:write",
		"Disconnect a calendar (its busy time disappears).",
		{ id: z.string() },
		{ destructiveHint: true, idempotentHint: true },
		async ({ id }) => {
			await api("DELETE", `/v1/calendar-feeds/${id}`);
			return `Calendar ${id} removed.`;
		},
	);
	tool(
		"rotate_feed_link",
		"mylife:write",
		"Make a new MyLife² feed link for calendar apps. The old link stops working.",
		{},
		{ destructiveHint: true },
		async () => {
			const r = await api<{ url: string }>("POST", "/v1/calendar-out/token");
			return `New feed link (shown once): ${r.url}`;
		},
	);
	tool(
		"turn_off_feed_link",
		"mylife:write",
		"Turn off the MyLife² feed link.",
		{},
		{ destructiveHint: true, idempotentHint: true },
		async () => {
			await api("DELETE", "/v1/calendar-out");
			return "Feed link turned off.";
		},
	);

	/** Companions and warnings on the day of `b`, after a change. */
	function clashLines(clashes: Clash[], blocks: Block[], list: BlockType[], zone: string) {
		const byId = new Map(blocks.map((b) => [b.id, b]));
		const fixable = clashes.some((c) => c.fixable);
		return [
			`Clashes${fixable ? ' (plan_week with mode "clashes" moves the planned ones)' : ""}:`,
			...clashes.map((c) => {
				const b = byId.get(c.blockId);
				const what = b ? `${nameOf(list, b.blockTypeId)} ${span(b, zone)}` : c.blockId;
				return `- ${what} overlaps ${c.with.title ?? "busy time"}${c.fixable ? " (planned, can move)" : " (placed by hand)"}`;
			}),
		];
	}

	/** Blocks on the event's day that it now clashes with, as a note for the reply. */
	async function clashNote(e: Event, list: BlockType[], zone: string) {
		const d = when(e.startsAt, zone).date;
		const from = instantAt(d, 0, zone).toISOString();
		const to = new Date(Date.parse(from) + DAY).toISOString();
		const [blocks, clashes] = await Promise.all([
			api<{ data: Block[] }>("GET", `/v1/blocks?from=${from}&to=${to}`).then((r) => r.data),
			api<{ data: Clash[] }>("GET", `/v1/clashes?from=${from}&to=${to}`).then((r) => r.data),
		]);
		const mine = clashes.filter((c) => c.with.title === e.title);
		return mine.length ? `\n${clashLines(mine, blocks, list, zone).join("\n")}` : "";
	}

	async function around(b: Block, list: BlockType[], zone: string) {
		const d = when(b.startsAt, zone).date;
		const from = instantAt(d, 0, zone).toISOString();
		const to = new Date(Date.parse(from) + DAY).toISOString();
		const [blocks, warnings] = await Promise.all([
			api<{ data: Block[] }>("GET", `/v1/blocks?from=${from}&to=${to}`).then((r) => r.data),
			api<{ data: (Violation & { blockIds: string[] })[] }>("GET", `/v1/rule-violations?from=${from}&to=${to}`).then(
				(r) => r.data,
			),
		]);
		const day = blocks.map((x) => `- ${nameOf(list, x.blockTypeId)} ${span(x, zone)} (id ${x.id})`);
		const warn = warnings.filter((w) => w.blockIds.includes(b.id)).map((w) => `- ${w.message}`);
		return `\nThat day:\n${day.join("\n")}${warn.length ? `\nWarnings:\n${warn.join("\n")}` : ""}`;
	}
}
