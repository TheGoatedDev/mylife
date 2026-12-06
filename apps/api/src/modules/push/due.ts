import { EVENT_REMIND_LEAD_MIN } from "@mylife/contracts";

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

/** Events whose reminder is due now: Remind me on, start within the fixed lead, not yet reminded for this start. */
export function dueEvents<T extends { remind: boolean; startsAt: Date; notifiedStartsAt: Date | null }>(
	events: T[],
	now: Date,
): T[] {
	return events.filter(
		(e) =>
			e.remind &&
			e.startsAt > now &&
			e.notifiedStartsAt?.getTime() !== e.startsAt.getTime() &&
			e.startsAt.getTime() - now.getTime() <= EVENT_REMIND_LEAD_MIN * 60_000,
	);
}

type FastCandidate = { startsAt: Date; endsAt: Date | null; goalMin: number; goalNotifiedAt: Date | null };
export const fastGoalAt = (f: FastCandidate) => new Date(f.startsAt.getTime() + f.goalMin * 60_000);

/**
 * Fasts whose goal was reached in the last hour, not ended before it, not yet notified for this goal time
 * (editing the start moves the goal, which notifies again). The hour keeps edits to old fasts quiet.
 */
export function dueFastGoals<T extends FastCandidate>(fasts: T[], now: Date): T[] {
	return fasts.filter((f) => {
		const goal = fastGoalAt(f);
		if (goal > now || now.getTime() - goal.getTime() > 3_600_000) return false;
		if (f.endsAt && f.endsAt < goal) return false;
		return f.goalNotifiedAt?.getTime() !== goal.getTime();
	});
}
