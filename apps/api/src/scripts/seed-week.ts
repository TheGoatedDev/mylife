// Seeds the owner's real week: block types and rules from the v1 plan. Safe to run again (skips what exists).
// Usage: OWNER_EMAIL=you@… pnpm --filter @mylife/api seed-week
import type { BlockKind, RuleParams } from "@mylife/contracts";
import { createDb, user } from "@mylife/db";
import { eq } from "drizzle-orm";
import { env } from "@/env";
import { createBlockType, listBlockTypes } from "@/modules/block-types/block-types.repo";
import { createRule, listRules } from "@/modules/rules/rules.repo";

const email = process.env.OWNER_EMAIL;
if (!email) throw new Error("Set OWNER_EMAIL");
const db = createDb(env.DATABASE_URL);
const [owner] = await db.select().from(user).where(eq(user.email, email.toLowerCase()));
if (!owner) throw new Error(`No user ${email}`);

const types: [name: string, kind: BlockKind, defaultDurationMin: number][] = [
	["Work", "mind", 60],
	["Lunch", "care", 60],
	["Walking pad", "body", 60],
	["Workout", "body", 60],
	["Shower", "care", 15],
	["Project work", "mind", 120],
	["Bike", "body", 60],
];
const existing = await listBlockTypes(db, owner.id);
for (const [name, kind, defaultDurationMin] of types)
	if (!existing.some((t) => t.name === name))
		existing.push(
			await createBlockType(db, owner.id, { name, kind, defaultDurationMin, notify: true, notifyLeadMin: 5 }),
		);
const id = (name: string) => existing.find((t) => t.name === name)?.id as string;

const weekdays = ["mon", "tue", "wed", "thu", "fri"] as const;
const everyDay = [...weekdays, "sat", "sun"] as const;
const rules: RuleParams[] = [
	{
		type: "container",
		blockTypeId: id("Work"),
		days: [...weekdays],
		start: "08:00",
		end: "17:00",
		cutBy: [id("Lunch")],
	},
	{
		type: "quota",
		blockTypeId: id("Lunch"),
		amount: 1,
		unit: "blocks",
		period: "day",
		priority: 1,
		days: [...weekdays],
	},
	// Lunch starts 12:00-14:00 (1 h, so it ends by 15:00).
	{ type: "window", blockTypeId: id("Lunch"), days: [...weekdays], start: "12:00", end: "15:00", hard: true },
	{
		type: "repeat-inside",
		blockTypeId: id("Walking pad"),
		containerTypeId: id("Work"),
		lengthMin: 60,
		gapMin: 30,
		gapMaxMin: 60,
	},
	{ type: "overlap-allow", a: id("Walking pad"), b: id("Work"), full: true },
	{ type: "overlap-allow", a: id("Work"), b: "busy" }, // meetings happen during work
	{ type: "quota", blockTypeId: id("Workout"), amount: 3, unit: "blocks", period: "week", priority: 2 },
	{ type: "window", blockTypeId: id("Workout"), days: [...everyDay], start: "07:00", end: "20:00", hard: true },
	{ type: "follows", blockTypeId: id("Workout"), followerTypeId: id("Shower"), gapMin: 0 },
	{ type: "quota", blockTypeId: id("Project work"), amount: 600, unit: "minutes", period: "week", priority: 3 },
	{ type: "window", blockTypeId: id("Project work"), days: [...everyDay], start: "07:00", end: "12:00", hard: false },
	{ type: "quota", blockTypeId: id("Bike"), amount: 3, unit: "blocks", period: "week", priority: 4 },
	{ type: "overlap-allow", a: id("Bike"), b: id("Project work"), full: true },
	{ type: "overlap-allow", a: id("Walking pad"), b: id("Project work"), full: true },
];
// jsonb reorders keys, so compare with sorted keys.
const key = (p: RuleParams) => JSON.stringify(p, Object.keys(p).sort());
const have = new Set((await listRules(db, owner.id)).map((r) => key(r.params)));
let added = 0;
for (const params of rules)
	if (!have.has(key(params))) {
		await createRule(db, owner.id, params);
		added++;
	}
console.log(`seeded ${email}: ${types.length} block types, ${added} new rules`);
process.exit(0);
