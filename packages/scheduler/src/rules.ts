import { BUSY, type Rule, type RuleViolation, weekdays } from "@mylife/contracts";

export type Span = { start: Date; end: Date };
export type Placed = Span & { id: string; blockTypeId: string };

const MIN = 60_000;
const addMin = (d: Date, min: number) => new Date(d.getTime() + min * MIN);
const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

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

/** Weekday key and minutes since midnight of an instant, on the owner's wall clock. */
function local(d: Date, timezone: string) {
	const parts = Object.fromEntries(
		new Intl.DateTimeFormat("en-GB", {
			timeZone: timezone,
			weekday: "short",
			hour: "2-digit",
			minute: "2-digit",
			hourCycle: "h23",
		})
			.formatToParts(d)
			.map((p) => [p.type, p.value]),
	);
	return {
		day: (parts.weekday as string).toLowerCase().slice(0, 3) as (typeof weekdays)[number],
		min: Number(parts.hour) * 60 + Number(parts.minute),
		hm: `${parts.hour}:${parts.minute}`,
	};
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
	busy: Span[];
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

	const allowed = (a: string, b: string) =>
		rules.some(({ params: p }) => p.type === "overlap-allow" && ((p.a === a && p.b === b) || (p.a === b && p.b === a)));
	for (const [i, x] of blocks.entries())
		for (const y of blocks.slice(i + 1))
			if (overlaps(x, y) && !allowed(x.blockTypeId, y.blockTypeId))
				out.push({
					ruleType: "overlap",
					blockIds: [x.id, y.id],
					message: `${typeName(x.blockTypeId)} overlaps ${typeName(y.blockTypeId)}`,
				});
	for (const x of blocks)
		if (busy.some((s) => overlaps(x, s)) && !allowed(x.blockTypeId, BUSY))
			out.push({ ruleType: "overlap", blockIds: [x.id], message: `${typeName(x.blockTypeId)} overlaps busy time` });

	return out;
}
