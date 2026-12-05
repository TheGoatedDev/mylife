import { BUSY, type Rule } from "@mylife/contracts";
import { allowance, companionsFor, overlapOk, type Placed, type Span } from "./rules";
import { instantAt, localDay, type Weekday } from "./time";

export type SolveInput = {
	/** The seven local dates of the week, Monday first. */
	weekDates: string[];
	now: Date;
	timezone: string;
	awake: Record<Weekday, { start: string; end: string }>;
	rules: Rule[];
	types: { id: string; defaultDurationMin: number }[];
	/** Blocks that stay: pinned, or already started. They block time and count toward goals. */
	fixed: Placed[];
	busy: Span[];
};
export type Proposed = Span & { blockTypeId: string; stacked: boolean };
export type Unfit = {
	ruleId: string;
	blockTypeId: string;
	missing: number;
	unit: "blocks" | "minutes";
	period: "week" | "day";
	date?: string;
};

type Quota = Extract<Rule["params"], { type: "quota" }>;
type Item = Span & { blockTypeId: string };

const STEP = 15;
const MIN = 60_000;
const hm = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const minutes = (s: Span) => (s.end.getTime() - s.start.getTime()) / MIN;
const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;
/** Lexicographic: the first differing entry decides. */
const lessThan = (a: number[], b: number[]) => {
	const i = a.findIndex((v, j) => v !== b[j]);
	return i >= 0 && (a[i] as number) < (b[i] as number);
};

/**
 * Greedy, deterministic week planner. Goals (quota rules) fill in priority order; each block goes in the
 * best legal slot: inside awake hours and hard windows, after `now`, clear of busy time and other blocks
 * (unless the pair may overlap), honouring gap rules, with its follows/precedes companions fitting too.
 * Best = in a soft window, then stacked on an allowed partner, then the day with fewest of that type, then earliest.
 */
export function solve(input: SolveInput): { proposed: Proposed[]; unfit: Unfit[] } {
	const { weekDates, now, timezone, awake, rules, types, fixed, busy } = input;
	const length = new Map(types.map((t) => [t.id, t.defaultDurationMin]));
	const params = rules.map((r) => r.params);
	/** May `item` overlap `other` (of type `otherType`)? A full-only allowance needs its `a` block inside its `b` block. */
	const mayOverlap = (item: Item, other: Span, otherType: string) => {
		const allow = allowance(rules, item.blockTypeId, otherType);
		return allow !== undefined && overlapOk(allow, { ...item, type: item.blockTypeId }, { ...other, type: otherType });
	};
	const windows = (typeId: string, hard: boolean) =>
		params.filter(
			(p): p is Extract<Rule["params"], { type: "window" }> =>
				p.type === "window" && p.blockTypeId === typeId && p.hard === hard,
		);
	const inWindow = (s: Span, w: { days: string[]; start: string; end: string }) => {
		const l = localDay(s.start, timezone);
		return w.days.includes(l.day) && l.min >= hm(w.start) && l.min + minutes(s) <= hm(w.end);
	};

	const placed: Item[] = [...fixed];
	const proposed: Proposed[] = [];
	const unfit: Unfit[] = [];

	/** Can `item` go in, given everything placed so far plus `extra`? Returns whether it stacks. */
	function fits(item: Item, extra: Item[]): { ok: boolean; stacked: boolean } {
		const l = localDay(item.start, timezone);
		const a = awake[l.day];
		const [from, to] = [hm(a.start), hm(a.end)];
		const end = to < from ? to + 24 * 60 : to; // awake past midnight
		if (item.start < now || l.min < from || l.min + minutes(item) > end || from === to)
			return { ok: false, stacked: false };
		if (windows(item.blockTypeId, true).some((w) => !inWindow(item, w))) return { ok: false, stacked: false };
		if (busy.some((b) => overlaps(item, b) && !mayOverlap(item, b, BUSY))) return { ok: false, stacked: false };
		let stacked = false;
		for (const other of [...placed, ...extra]) {
			if (overlaps(item, other)) {
				if (!mayOverlap(item, other, other.blockTypeId)) return { ok: false, stacked: false };
				// Stacking means doing both at once: only full containment counts (a partial overlap is allowed, not preferred).
				if (other.start <= item.start && item.end <= other.end) stacked = true;
			}
			for (const p of params)
				if (
					p.type === "gap" &&
					((p.a === item.blockTypeId && p.b === other.blockTypeId) ||
						(p.b === item.blockTypeId && p.a === other.blockTypeId)) &&
					Math.max(other.start.getTime() - item.end.getTime(), item.start.getTime() - other.end.getTime()) / MIN <
						p.minGapMin
				)
					return { ok: false, stacked: false };
		}
		return { ok: true, stacked };
	}

	const credit = (q: Quota, dates: string[]) =>
		placed
			.filter((b) => b.blockTypeId === q.blockTypeId && dates.includes(localDay(b.start, timezone).date))
			.reduce((sum, b) => sum + (q.unit === "blocks" ? 1 : minutes(b)), 0);

	const goals = rules
		.map((r, i) => ({ r, i }))
		.filter((x): x is { r: Rule & { params: Quota }; i: number } => x.r.params.type === "quota")
		.sort((x, y) => x.r.params.priority - y.r.params.priority || x.i - y.i);

	for (const { r } of goals) {
		const q = r.params;
		const scopes = q.period === "week" ? [weekDates] : weekDates.map((d) => [d]);
		for (const dates of scopes) {
			let missing = q.amount - credit(q, dates);
			while (missing > 0) {
				const len =
					q.unit === "blocks"
						? (length.get(q.blockTypeId) ?? 60)
						: Math.min(length.get(q.blockTypeId) ?? 60, Math.ceil(missing / STEP) * STEP);
				const best = bestSlot(q.blockTypeId, len, dates);
				if (!best) break;
				for (const it of best.items) placed.push(it);
				proposed.push(...best.items.map((it, i) => ({ ...it, stacked: i === 0 ? best.stacked : false })));
				missing -= q.unit === "blocks" ? 1 : len;
			}
			if (missing > 0)
				unfit.push({
					ruleId: r.id,
					blockTypeId: q.blockTypeId,
					missing,
					unit: q.unit,
					period: q.period,
					...(q.period === "day" && { date: dates[0] }),
				});
		}
	}
	return { proposed, unfit };

	function bestSlot(typeId: string, len: number, dates: string[]) {
		const soft = windows(typeId, false);
		let best: { items: Item[]; stacked: boolean; score: number[] } | undefined;
		for (const date of dates) {
			const day = localDay(instantAt(date, 12 * 60, timezone), timezone).day;
			const a = awake[day];
			const dayCount = placed.filter(
				(b) => b.blockTypeId === typeId && localDay(b.start, timezone).date === date,
			).length;
			for (let m = hm(a.start); m + len <= (hm(a.end) < hm(a.start) ? hm(a.end) + 1440 : hm(a.end)); m += STEP) {
				const start = instantAt(date, m, timezone);
				const main: Item = { blockTypeId: typeId, start, end: new Date(start.getTime() + len * MIN) };
				const head = fits(main, []);
				if (!head.ok) continue;
				const companions = companionsFor(main, rules, (id) => length.get(id) ?? 15);
				if (!companions.every((c, i) => fits(c, [main, ...companions.slice(0, i)]).ok)) continue;
				const score = [
					soft.length && soft.some((w) => inWindow(main, w)) ? 0 : soft.length ? 1 : 0,
					head.stacked ? 0 : 1,
					dayCount,
					start.getTime(),
				];
				if (!best || lessThan(score, best.score)) best = { items: [main, ...companions], stacked: head.stacked, score };
			}
		}
		return best;
	}
}
