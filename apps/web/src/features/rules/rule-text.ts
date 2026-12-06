import { BUSY, type RuleParams } from "@mylife/contracts";

const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const cap = (d: string) => d.charAt(0).toUpperCase() + d.slice(1);
const mins = (m: number) => (m >= 60 && m % 60 === 0 ? `${m / 60} h` : `${m} min`);

/** "Mon–Fri" for a run of three or more days, otherwise a list. */
export function daysText(list: string[]) {
	const idx = list.map((d) => days.indexOf(d)).sort((a, b) => a - b);
	const run = idx.length > 2 && idx.every((v, i) => i === 0 || v === (idx[i - 1] as number) + 1);
	if (idx.length === 7) return "every day";
	const names = idx.map((i) => cap(days[i] as string));
	return run ? `${names[0]}–${names.at(-1)}` : names.join(", ");
}

/** A rule as one plain sentence. */
export function ruleText(p: RuleParams, name: (id: string) => string) {
	const n = (id: string) => (id === BUSY ? "busy time" : name(id));
	switch (p.type) {
		case "follows":
			return `${n(p.followerTypeId)} follows ${n(p.blockTypeId)}${p.gapMin ? `, ${mins(p.gapMin)} after` : ""}`;
		case "precedes":
			return `${n(p.precederTypeId)} comes before ${n(p.blockTypeId)}${p.gapMin ? `, ${mins(p.gapMin)} before` : ""}`;
		case "gap":
			return `Keep ${n(p.a)} and ${n(p.b)} at least ${mins(p.minGapMin)} apart`;
		case "window":
			return `${n(p.blockTypeId)} ${p.hard ? "only" : "preferably"} ${p.start}–${p.end}, ${daysText(p.days)}`;
		case "overlap-allow":
			return p.full ? `${n(p.a)} can run inside ${n(p.b)} (fully inside only)` : `${n(p.a)} can overlap ${n(p.b)}`;
		case "quota": {
			const amount = p.unit === "blocks" ? `${p.amount} ${p.amount === 1 ? "time" : "times"}` : mins(p.amount);
			return `Goal: ${n(p.blockTypeId)} ${amount} a ${p.period}${p.days ? ` (${daysText(p.days)})` : ""} (priority ${p.priority})`;
		}
		case "container":
			return `${n(p.blockTypeId)} ${p.start}–${p.end}, ${daysText(p.days)}${p.cutBy.length ? `, split by ${p.cutBy.map(n).join(", ")}` : ""}`;
		case "fast":
			return `Fast ${p.hours} h from ${p.startBy}, ${daysText(p.days)}; meals stay outside it`;
		case "repeat-inside":
			return `${n(p.blockTypeId)} repeats inside ${n(p.containerTypeId)}: ${mins(p.lengthMin)} blocks, ${p.gapMin}–${p.gapMaxMin} min breaks${p.capMinPerDay ? `, at most ${mins(p.capMinPerDay)} a day` : ""}`;
	}
}
