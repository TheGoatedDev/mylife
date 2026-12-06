import { blockTypes, type Db } from "@mylife/db";
import { event, withEvent } from "@mylife/telemetry";
import { inArray } from "drizzle-orm";
import { getOrCreateSettings } from "@/modules/settings";
import { dueBlocks, dueEvents, dueFastGoals, fastGoalAt } from "./due";
import * as repo from "./push.repo";
import type { Pusher, PushSub } from "./pusher";

const gone = (status: number) => status === 404 || status === 410;

/** Sends to every device of a user; removes subscriptions the push service says are gone. */
export async function sendToUser(db: Db, pusher: Pusher, userId: string, payload: Parameters<Pusher["send"]>[1]) {
	let sent = 0;
	let failed = 0;
	let removed = 0;
	for (const sub of await repo.subscriptionsOf(db, userId)) {
		const status = await pusher.send(sub as PushSub, payload).catch(() => 0);
		if (status >= 200 && status < 300) sent++;
		else if (gone(status)) {
			await repo.removeEndpoint(db, sub.endpoint);
			removed++;
		} else failed++;
	}
	return { sent, failed, removed };
}

/** One cron run: remind every block and event whose lead time has come, once per start time. */
export function sendDueReminders(db: Db, pusher: Pusher, now = new Date()) {
	return withEvent(
		"cron push.reminders",
		{ "app.cron.name": "push.reminders", "app.cron.scheduled_at": now.toISOString() },
		async () => {
			const upcoming = await repo.upcomingBlocks(db, now);
			const typeIds = [...new Set(upcoming.map((b) => b.blockTypeId))];
			const types = typeIds.length ? await db.select().from(blockTypes).where(inArray(blockTypes.id, typeIds)) : [];
			const names = new Map(types.map((t) => [t.id, t.name]));
			const due = [
				...dueBlocks(upcoming, types, now).map((b) => ({
					...b,
					title: names.get(b.blockTypeId) ?? "Block",
					mark: repo.markReminded,
				})),
				...dueEvents(await repo.upcomingEvents(db, now), now).map((e) => ({
					...e,
					mark: repo.markEventReminded,
					isEvent: true,
				})),
			];
			let sent = 0;
			let failed = 0;
			let removed = 0;
			for (const b of due) {
				const { timezone } = await getOrCreateSettings(db, b.userId);
				const local = new Intl.DateTimeFormat("en-GB", {
					timeZone: timezone,
					hour: "2-digit",
					minute: "2-digit",
				}).format(b.startsAt);
				const mins = Math.max(1, Math.round((b.startsAt.getTime() - now.getTime()) / 60_000));
				const r = await sendToUser(db, pusher, b.userId, {
					title: `${b.title} at ${local}`,
					body: `Starts in ${mins} min`,
					tag: b.id,
					url: `/?week=${b.startsAt.toISOString().slice(0, 10)}`, // any date in the week works
				});
				await b.mark(db, b.id, b.startsAt);
				sent += r.sent;
				failed += r.failed;
				removed += r.removed;
			}
			// Fast goals: one "done" push when a fast reaches its goal.
			const goals = dueFastGoals(await repo.recentFastsForGoal(db, now), now);
			for (const f of goals) {
				const r = await sendToUser(db, pusher, f.userId, {
					title: `${f.goalMin / 60} h fast done`,
					body: f.source === "solver" ? "Your eating window is open." : "Goal reached. End the fast when you eat.",
					tag: `fast-${f.id}`,
					url: "/fasting",
				});
				await repo.markFastGoalNotified(db, f.id, fastGoalAt(f));
				sent += r.sent;
				failed += r.failed;
				removed += r.removed;
			}
			event.set({
				"app.push.fast_goal_count": goals.length,
				"app.push.due_count": due.length,
				"app.push.event_due_count": due.filter((d) => "isEvent" in d).length,
				"app.push.sent_count": sent,
				"app.push.failed_count": failed,
				"app.push.expired_removed_count": removed,
			});
		},
	);
}

// shortcut: in-process timer, single API instance only; move to a job queue if the API ever runs replicas.
export function startReminderSender(db: Db, pusher: Pusher) {
	const timer = setInterval(() => void sendDueReminders(db, pusher).catch(() => {}), 60_000);
	timer.unref();
	return () => clearInterval(timer);
}
