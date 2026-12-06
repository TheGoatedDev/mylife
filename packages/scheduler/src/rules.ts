import { BUSY, type Rule, type RuleViolation, weekdays } from "@mylife/contracts";
import { localDay } from "./time";

export type Span = { start: Date; end: Date };
export type Placed = Span & { id: string; blockTypeId: string };
/** Busy time: a Proton busy interval (no title) or a one-off event. */
export type Busy = Span & { title?: string };

const MIN = 60_000;
const addMin = (d: Date, min: number) => new Date(d.getTime() + min * MIN);
const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;
const inside = (inner: Span, outer: Span) => inner.start >= outer.start && inner.end <= outer.end;

/** Does this overlap satisfy the allowance? A `full` allowance needs the `a`-type block inside the `b`-type one. */
export function overlapOk(
	allow: { a: string; full?: boolean },
	x: Span & { type: string },
	y: Span & { type: string },
) {
	if (!allow.full) return true;
	return x.type === allow.a ? inside(x, y) : inside(y, x);
}

/** The overlap allowance for a pair of block types (or BUSY), if any. */
export function allowance(rules: Rule[], a: string, b: string) {
	for (const { params: p } of rules)
		if (p.type === "overlap-allow" && ((p.a === a && p.b === b) || (p.a === b && p.b === a))) return p;
}

/**
 * Blocks overlapping busy time without an allowance that covers it. `partly`: an allowance exists but needs the
 * block fully inside (or around) the busy time and it isn't. `with` is the first busy span that clashes.
 */
export function findClashes<B extends Busy>(blocks: Placed[], busy: B[], rules: Rule[]) {
	const out: { block: Placed; with: B; partly: boolean }[] = [];
	for (const x of blocks) {
		const allow = allowance(rules, x.blockTypeId, BUSY);
		const hit = busy.find(
			(s) => overlaps(x, s) && (!allow || !overlapOk(allow, { ...x, type: x.blockTypeId }, { ...s, type: BUSY })),
		);
		if (hit) out.push({ block: x, with: hit, partly: Boolean(allow) });
	}
	return out;
}

/** Blocks that rules add when `placed` is put down by hand: followers after it, preceders before it. */
export function companionsFor(
	placed: Span & { blockTypeId: string },
	rules: Rule[],
	defaultMin: (blockTypeId: string) => number,
): (Span & { blockTypeId: string })[] {
	const out: (Span & { blockTypeId: string })[] = [];
	for (const { params: p } of rules) {
		if (p.type === "follows" && p.blockTypeId === placed.blockTypeId) {
			const start = addMin(placed.end, p.gapMin);
			out.push({ blockTypeId: p.followerTypeId, start, end: addMin(start, defaultMin(p.followerTypeId)) });
		}
		if (p.type === "precedes" && p.blockTypeId === placed.blockTypeId) {
			const end = addMin(placed.start, -p.gapMin);
			out.push({ blockTypeId: p.precederTypeId, start: addMin(end, -defaultMin(p.precederTypeId)), end });
		}
	}
	return out;
}

/** Weekday, minutes since midnight and "HH:MM" of an instant on the owner's wall clock. */
function local(d: Date, timezone: string) {
	const l = localDay(d, timezone);
	return { ...l, hm: `${String(Math.floor(l.min / 60)).padStart(2, "0")}:${String(l.min % 60).padStart(2, "0")}` };
}

const dayLabel = (d: string) => d.charAt(0).toUpperCase() + d.slice(1);
/** "Mon–Fri" for a run of consecutive days, otherwise "Mon, Wed". */
function daysLabel(days: string[]) {
	const idx = days.map((d) => weekdays.indexOf(d as (typeof weekdays)[number])).sort((a, b) => a - b);
	const run = idx.every((v, i) => i === 0 || v === (idx[i - 1] as number) + 1);
	const names = idx.map((i) => dayLabel(weekdays[i] as string));
	return run && names.length > 2 ? `${names[0]}–${names.at(-1)}` : names.join(", ");
}
const hoursLabel = (min: number) =>
	(min % 60 ? `${Math.floor(min / 60)} h ${min % 60} m` : `${min / 60} h`).replace(/^0 h /, "");

/**
 * Warnings for blocks placed by hand: outside a hard window, closer than a gap rule allows,
 * or overlapping something (another block or busy time) without an overlap allowance.
 */
export function ruleViolations(input: {
	blocks: Placed[];
	busy: Busy[];
	rules: Rule[];
	typeName: (blockTypeId: string) => string;
	timezone: string;
}): RuleViolation[] {
	const { blocks, busy, rules, typeName, timezone } = input;
	const out: RuleViolation[] = [];

	for (const r of rules) {
		const p = r.params;
		if (p.type !== "window" || !p.hard) continue;
		const [ws, we] = [p.start, p.end].map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)));
		for (const b of blocks.filter((x) => x.blockTypeId === p.blockTypeId)) {
			const s = local(b.start, timezone);
			const e = local(b.end, timezone);
			const len = (b.end.getTime() - b.start.getTime()) / MIN;
			const inside = p.days.includes(s.day) && s.min >= (ws as number) && s.min + len <= (we as number);
			if (!inside)
				out.push({
					ruleId: r.id,
					ruleType: "window",
					blockIds: [b.id],
					message: `${typeName(b.blockTypeId)} ${s.hm}–${e.hm} is outside its window (${p.start}–${p.end}, ${daysLabel(p.days)})`,
				});
		}
	}

	for (const r of rules) {
		const p = r.params;
		if (p.type !== "gap") continue;
		for (const [i, x] of blocks.entries())
			for (const y of blocks.slice(i + 1)) {
				const pair =
					(x.blockTypeId === p.a && y.blockTypeId === p.b) || (x.blockTypeId === p.b && y.blockTypeId === p.a);
				const apart = Math.max(y.start.getTime() - x.end.getTime(), x.start.getTime() - y.end.getTime()) / MIN;
				if (pair && apart < p.minGapMin)
					out.push({
						ruleId: r.id,
						ruleType: "gap",
						blockIds: [x.id, y.id],
						message: `${typeName(x.blockTypeId)} and ${typeName(y.blockTypeId)} need ${hoursLabel(p.minGapMin)} between them`,
					});
			}
	}

	const partly = (inner: string, outer: string) => `${inner} only partly overlaps ${outer} (it must sit fully inside)`;
	for (const [i, x] of blocks.entries())
		for (const y of blocks.slice(i + 1)) {
			if (!overlaps(x, y)) continue;
			const allow = allowance(rules, x.blockTypeId, y.blockTypeId);
			const [inner, outer] = x.blockTypeId === allow?.a ? [x, y] : [y, x];
			if (!allow)
				out.push({
					ruleType: "overlap",
					blockIds: [x.id, y.id],
					message: `${typeName(x.blockTypeId)} overlaps ${typeName(y.blockTypeId)}`,
				});
			else if (!overlapOk(allow, { ...x, type: x.blockTypeId }, { ...y, type: y.blockTypeId }))
				out.push({
					ruleType: "overlap",
					blockIds: [x.id, y.id],
					message: partly(typeName(inner.blockTypeId), typeName(outer.blockTypeId)),
				});
		}
	for (const c of findClashes(blocks, busy, rules)) {
		const what = c.with.title ?? "busy time";
		const name = typeName(c.block.blockTypeId);
		out.push({
			ruleType: "overlap",
			blockIds: [c.block.id],
			message: c.partly ? partly(name, what) : `${name} overlaps ${what}`,
		});
	}

	return out;
}
