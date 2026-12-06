import { createHash } from "node:crypto";
import type { Plan } from "@mylife/contracts";
import type { Db } from "@mylife/db";
import { instantAt, solve, weekDates } from "@mylife/scheduler";
import { event } from "@mylife/telemetry";
import { listBlockTypes } from "@/modules/block-types";
import { listBlocks } from "@/modules/blocks";
import { listBusy } from "@/modules/calendar-in";
import { listEvents } from "@/modules/events";
import { listRules } from "@/modules/rules";
import { getOrCreateSettings } from "@/modules/settings";

const hoursText = (min: number) =>
	(min % 60 ? `${Math.floor(min / 60)} h ${min % 60} m` : `${min / 60} h`).replace(/^0 h /, "");

/** Works out the plan for one week (pure apart from reads); `apply` gives what accept needs to write. */
export async function computePlan(db: Db, userId: string, week: string, now = new Date()) {
	const started = performance.now();
	const [settings, types, rules] = await Promise.all([
		getOrCreateSettings(db, userId),
		listBlockTypes(db, userId),
		listRules(db, userId),
	]);
	const dates = weekDates(week);
	const from = instantAt(week, 0, settings.timezone);
	const to = instantAt(weekDates(dates[6] as string)[1] as string, 0, settings.timezone);
	const [blocks, busy, events] = await Promise.all([
		listBlocks(db, userId, from, to),
		listBusy(db, userId, from, to),
		listEvents(db, userId, from, to),
	]);

	// Future, unpinned solver blocks are replaced; everything else stays and counts toward goals.
	const replaceable = blocks.filter((b) => b.source === "solver" && !b.pinned && new Date(b.startsAt) >= now);
	const kept = blocks.filter((b) => !replaceable.includes(b));
	const result = solve({
		weekDates: dates,
		now,
		timezone: settings.timezone,
		awake: settings.awakeHours,
		rules,
		types,
		fixed: kept.map((b) => ({
			id: b.id,
			blockTypeId: b.blockTypeId,
			start: new Date(b.startsAt),
			end: new Date(b.endsAt),
		})),
		// shortcut: all-day busy (holidays, OOO) does not block time; revisit if plans land on days off.
		busy: [...busy.filter((b) => !b.allDay), ...events].map((b) => ({
			start: new Date(b.startsAt),
			end: new Date(b.endsAt),
		})),
	});

	const name = new Map(types.map((t) => [t.id, t.name]));
	const amount = new Map(rules.map((r) => [r.id, r.params.type === "quota" ? r.params.amount : 0]));
	const proposed = result.proposed.map((p) => ({
		blockTypeId: p.blockTypeId,
		startsAt: p.start.toISOString(),
		endsAt: p.end.toISOString(),
		stacked: p.stacked,
	}));
	const removed = replaceable.map((b) => b.id);
	const plan: Plan = {
		week,
		planHash: createHash("sha256").update(JSON.stringify({ proposed, removed })).digest("hex").slice(0, 16),
		proposed,
		removed,
		unfit: result.unfit.map((u) => {
			const of =
				u.unit === "blocks"
					? `${u.missing} of ${amount.get(u.ruleId)}`
					: `${hoursText(u.missing)} of ${hoursText(amount.get(u.ruleId) ?? 0)}`;
			const when =
				u.period === "week" ? "this week" : `on ${new Date(`${u.date}T12:00:00Z`).toUTCString().slice(0, 11)}`;
			return {
				ruleId: u.ruleId,
				blockTypeId: u.blockTypeId,
				missing: u.missing,
				message: `${name.get(u.blockTypeId) ?? "Block"}: ${of} ${when} didn't fit`,
			};
		}),
	};
	event.set({
		"app.solver.duration_ms": Math.round(performance.now() - started),
		"app.solver.placed_count": proposed.length,
		"app.solver.removed_count": removed.length,
		"app.solver.unfit_count": plan.unfit.length,
		"app.solver.stacked_count": proposed.filter((p) => p.stacked).length,
		"app.solver.horizon_days": 7,
		"app.solver.goal_count": rules.filter((r) => r.params.type === "quota").length,
		"app.solver.container_count": rules.filter((r) => r.params.type === "container").length,
		"app.solver.repeat_placed_count": result.proposed.filter((p) =>
			rules.some((r) => r.params.type === "repeat-inside" && r.params.blockTypeId === p.blockTypeId),
		).length,
	});
	return { plan, apply: { removeIds: removed, items: result.proposed } };
}
