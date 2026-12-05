type Candidate = { id: string; blockTypeId: string; startsAt: Date; notifiedStartsAt: Date | null };
type TypeSettings = { id: string; notify: boolean; notifyLeadMin: number };

/** Blocks whose reminder is due now: type has reminders on, start is within its lead time, not yet reminded for this start. */
export function dueBlocks<T extends Candidate>(blocks: T[], types: TypeSettings[], now: Date): T[] {
	const byId = new Map(types.map((t) => [t.id, t]));
	return blocks.filter((b) => {
		const t = byId.get(b.blockTypeId);
		if (!t?.notify || b.startsAt <= now) return false;
		if (b.notifiedStartsAt?.getTime() === b.startsAt.getTime()) return false;
		return b.startsAt.getTime() - now.getTime() <= t.notifyLeadMin * 60_000;
	});
}
