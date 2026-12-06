import type { Fast } from "@mylife/api-client";
import { useEffect, useState } from "react";

const MIN = 60_000;

/** "16 h", "15 h 42 m", "40 m". */
export function hoursText(min: number) {
	const h = Math.floor(min / 60);
	const m = Math.floor(min % 60);
	if (!h) return `${m} m`;
	return m ? `${h} h ${m} m` : `${h} h`;
}

/** Actual length so far: to the end, or to now for a running fast. Never negative (a planned fast not yet begun). */
export function elapsedMin(f: Pick<Fast, "startsAt" | "endsAt">, now: Date) {
	const end = f.endsAt && Date.parse(f.endsAt) < now.getTime() ? Date.parse(f.endsAt) : now.getTime();
	return Math.max(0, (end - Date.parse(f.startsAt)) / MIN);
}

export const isRunning = (f: Pick<Fast, "startsAt" | "endsAt">, now: Date) =>
	Date.parse(f.startsAt) <= now.getTime() && (!f.endsAt || Date.parse(f.endsAt) > now.getTime());

export function plannedMin(f: Pick<Fast, "plannedStartsAt" | "plannedEndsAt">) {
	if (!f.plannedStartsAt || !f.plannedEndsAt) return null;
	return (Date.parse(f.plannedEndsAt) - Date.parse(f.plannedStartsAt)) / MIN;
}

/** A finished fast hit its goal when it lasted at least goalMin. */
export const goalHit = (f: Pick<Fast, "startsAt" | "endsAt" | "goalMin">, now: Date) => elapsedMin(f, now) >= f.goalMin;

/** The running fast, if any, from a list. */
export const runningOf = (fasts: Fast[], now: Date) => fasts.find((f) => isRunning(f, now));

/** Current time on every render; also re-renders every `ms` so running timers move. */
export function useNow(ms = 30_000) {
	const [, setTick] = useState(0);
	useEffect(() => {
		const id = setInterval(() => setTick((t) => t + 1), ms);
		return () => clearInterval(id);
	}, [ms]);
	return new Date();
}
