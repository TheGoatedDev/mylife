import { createHash } from "node:crypto";
import type { Plan, PlanMode } from "@mylife/contracts";
import type { Db } from "@mylife/db";
import { companionsFor, findClashes, instantAt, solve, weekDates } from "@mylife/scheduler";
import { event } from "@mylife/telemetry";
import { listBlockTypes } from "@/modules/block-types";
import { listBlocks } from "@/modules/blocks";
import { listBusy } from "@/modules/calendar-in";
import { listEvents } from "@/modules/events";
import { listFasts } from "@/modules/fasts";
import { listRules } from "@/modules/rules";
import { getOrCreateSettings } from "@/modules/settings";

const hoursText = (min: number) =>
	(min % 60 ? `${Math.floor(min / 60)} h ${min % 60} m` : `${min / 60} h`).replace(/^0 h /, "");

export const span = (b: { startsAt: string; endsAt: string }) => ({
	start: new Date(b.startsAt),
	end: new Date(b.endsAt),
});

/** Works out the plan for one week (pure apart from reads); `apply` gives what accept needs to write. */
export async function computePlan(db: Db, userId: string, week: string, mode: PlanMode = "rest", now = new Date()) {
	const started = performance.now();
	const [settings, types, rules] = await Promise.all([
		getOrCreateSettings(db, userId),
		listBlockTypes(db, userId),
		listRules(db, userId),
	]);
	const dates = weekDates(week);
	const from = instantAt(week, 0, settings.timezone);
	const to = instantAt(weekDates(dates[6] as string)[1] as string, 0, settings.timezone);
	const [blocks, busy, events, fasts] = await Promise.all([
		listBlocks(db, userId, from, to),
		listBusy(db, userId, from, to),
		listEvents(db, userId, from, to),
		listFasts(db, userId, from, to),
	]);

	const busyTime = [
		...busy.filter((b) => !b.allDay).map((b) => ({ ...span(b), title: b.title })),
		...events.map((e) => ({ ...span(e), title: e.title })),
	];
	// Future, unpinned solver blocks are replaced ("clashes": only those over busy time); the rest stay and count.
	const future = blocks.filter((b) => b.source === "solver" && !b.pinned && new Date(b.startsAt) >= now);
	const clashing = new Set(
		findClashes(
			future.map((b) => ({ ...span(b), id: b.id, blockTypeId: b.blockTypeId })),
			busyTime,
			rules,
		).map((c) => c.block.id),
	);
	// A moved block takes its companions with it (Workout's Shower), so none is left behind.
	const length = (id: string) => types.find((t) => t.id === id)?.defaultDurationMin ?? 15;
	const companions = future
		.filter((b) => clashing.has(b.id))
		.flatMap((b) => companionsFor({ ...span(b), blockTypeId: b.blockTypeId }, rules, length));
	const isCompanion = (b: (typeof future)[number]) =>
		companions.some((x) => x.blockTypeId === b.blockTypeId && x.start.getTime() === Date.parse(b.startsAt));
	const replaceable = mode === "clashes" ? future.filter((b) => clashing.has(b.id) || isCompanion(b)) : future;
	const kept = blocks.filter((b) => !replaceable.includes(b));
	// Planned fasts not started or edited are replanned with the rest; "clashes" leaves every fast alone.
	const replaceableFasts =
		mode === "rest" ? fasts.filter((f) => f.source === "solver" && !f.pinned && new Date(f.startsAt) >= now) : [];
	const keptFasts = fasts
		.filter((f) => !replaceableFasts.includes(f))
		.map((f) => {
			const start = new Date(f.startsAt);
			// A running manual fast has no end yet: assume it runs to its goal.
			const end = f.endsAt
				? new Date(f.endsAt)
				: new Date(Math.max(now.getTime(), start.getTime() + f.goalMin * 60_000));
			return { start, end };
		});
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
		busy: busyTime,
		fixedFasts: keptFasts,
	});
	const newFasts = mode === "rest" ? result.fasts : [];

	const name = new Map(types.map((t) => [t.id, t.name]));
	const amount = new Map(rules.map((r) => [r.id, r.params.type === "quota" ? r.params.amount : 0]));
	const proposed = result.proposed.map((p) => ({
		blockTypeId: p.blockTypeId,
		startsAt: p.start.toISOString(),
		endsAt: p.end.toISOString(),
		stacked: p.stacked,
	}));
	const removed = replaceable.map((b) => b.id);
	const proposedFasts = newFasts.map((f) => ({
		startsAt: f.start.toISOString(),
		endsAt: f.end.toISOString(),
		goalMin: f.goalMin,
	}));
	const removedFasts = replaceableFasts.map((f) => f.id);
	const plan: Plan = {
		week,
		mode,
		planHash: createHash("sha256")
			.update(JSON.stringify({ mode, proposed, removed, proposedFasts, removedFasts }))
			.digest("hex")
			.slice(0, 16),
		proposed,
		removed,
		proposedFasts,
		removedFasts,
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
		"app.plan.mode": mode,
		"app.solver.clash_count": clashing.size,
		"app.solver.duration_ms": Math.round(performance.now() - started),
		"app.solver.placed_count": proposed.length,
		"app.solver.removed_count": removed.length,
		"app.solver.unfit_count": plan.unfit.length,
		"app.solver.stacked_count": proposed.filter((p) => p.stacked).length,
		"app.solver.fast_placed_count": newFasts.length,
		"app.solver.fast_shifted_count": newFasts.filter((f) => f.shifted).length,
		"app.solver.horizon_days": 7,
		"app.solver.goal_count": rules.filter((r) => r.params.type === "quota").length,
		"app.solver.container_count": rules.filter((r) => r.params.type === "container").length,
		"app.solver.repeat_placed_count": result.proposed.filter((p) =>
			rules.some((r) => r.params.type === "repeat-inside" && r.params.blockTypeId === p.blockTypeId),
		).length,
	});
	return { plan, apply: { removeIds: removed, items: result.proposed, removeFastIds: removedFasts, fasts: newFasts } };
}
