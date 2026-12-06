import {
	type Fast,
	useDeleteFast,
	useListFastsSuspense,
	useListRulesSuspense,
	useStartFast,
	useUpdateFast,
} from "@mylife/api-client";
import { DEFAULT_FAST_GOAL_MIN, FAST_PRESET_HOURS } from "@mylife/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { problemMessage } from "@/lib/problem";
import { cn } from "@/lib/utils";
import { elapsedMin, goalHit, hoursText, plannedMin, runningOf, useNow } from "./fast-math";

/** Refetch every fasts query (history and week ranges). */
export const useRefreshFasts = () => {
	const queryClient = useQueryClient();
	return () => queryClient.invalidateQueries({ queryKey: [{ url: "/v1/fasts" }] });
};

export function FastingPage() {
	const now = useNow();
	const { data } = useListFastsSuspense();
	const running = runningOf(data.data, now);
	const history = data.data.filter((f) => f !== running);

	return (
		<div className="mx-auto grid w-full max-w-3xl min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-8 px-4 py-6 md:px-6">
			<h1 className="text-xl font-semibold tracking-tight text-cream-100">Fasting</h1>
			{running ? <RunningFast fast={running} now={now} /> : <StartFast />}
			<section aria-labelledby="fast-history" className="flex flex-col gap-3">
				<h2 id="fast-history" className="text-base font-semibold text-cream-100">
					History
				</h2>
				{history.length === 0 ? (
					<p className="text-sm text-muted-foreground">No fasts yet.</p>
				) : (
					<ul className="flex flex-col gap-1">
						{history.map((f) => (
							<HistoryRow key={f.id} fast={f} now={now} />
						))}
					</ul>
				)}
			</section>
		</div>
	);
}

/** Ends a running fast now; a planned fast that ends early is a broken fast. */
export function useEndFast() {
	const refresh = useRefreshFasts();
	const update = useUpdateFast();
	return (f: Fast) =>
		update
			.mutateAsync({ path: { id: f.id }, body: { endsAt: new Date().toISOString() } })
			.then(refresh)
			.catch((e) => toast.error(problemMessage(e)));
}

function RunningFast({ fast, now }: { fast: Fast; now: Date }) {
	const end = useEndFast();
	const [editing, setEditing] = useState(false);
	const done = elapsedMin(fast, now);
	const pct = Math.min(100, Math.round((done / fast.goalMin) * 100));
	return (
		<section aria-label="Current fast" className="grid gap-4 rounded-lg bg-card p-5">
			<div className="flex flex-wrap items-end gap-x-6 gap-y-2">
				<div className="mr-auto">
					<p className="text-sm text-muted-foreground">
						{fast.source === "solver" ? "Planned fast" : "Fasting"} since {format(new Date(fast.startsAt), "EEE HH:mm")}
					</p>
					<p className="text-3xl font-semibold tabular-nums text-cream-100" data-testid="fast-elapsed">
						{hoursText(done)}
					</p>
					<p className="text-xs text-muted-foreground">
						of {hoursText(fast.goalMin)}
						{fast.endsAt && ` · ends ${format(new Date(fast.endsAt), "EEE HH:mm")}`}
					</p>
				</div>
				<div className="flex gap-2">
					<Button variant="ghost" onClick={() => setEditing(true)} disabled={editing}>
						<Pencil />
						Edit start
					</Button>
					<Button variant={fast.source === "solver" ? "outline" : "default"} onClick={() => end(fast)}>
						{fast.source === "solver" ? "Broke fast" : "End fast"}
					</Button>
				</div>
			</div>
			{editing && <FastTimesForm fast={fast} onDone={() => setEditing(false)} />}
			<div
				role="progressbar"
				aria-label="Fast progress"
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={pct}
				className="h-2 overflow-hidden rounded-full bg-night-800"
			>
				<div className="h-full rounded-full bg-tide" style={{ width: `${pct}%` }} />
			</div>
		</section>
	);
}

function StartFast() {
	const refresh = useRefreshFasts();
	const start = useStartFast();
	const { data: rules } = useListRulesSuspense();
	const rule = rules.data.find((r) => r.params.type === "fast")?.params;
	const [goalMin, setGoalMin] = useState(rule?.type === "fast" ? rule.hours * 60 : DEFAULT_FAST_GOAL_MIN);
	const presets = [...new Set([goalMin / 60, ...FAST_PRESET_HOURS])].sort((a, b) => a - b);
	return (
		<section aria-labelledby="start-fast" className="grid gap-4 rounded-lg bg-card p-5">
			<h2 id="start-fast" className="text-base font-semibold text-cream-100">
				Not fasting
			</h2>
			<fieldset className="flex flex-wrap items-center gap-2">
				<legend className="mb-2 text-sm text-muted-foreground">Goal</legend>
				{presets.map((h) => (
					<Button
						key={h}
						size="sm"
						variant={goalMin === h * 60 ? "default" : "outline"}
						aria-pressed={goalMin === h * 60}
						onClick={() => setGoalMin(h * 60)}
					>
						{h} h
					</Button>
				))}
			</fieldset>
			<Button
				className="justify-self-start"
				disabled={start.isPending}
				onClick={() =>
					start
						.mutateAsync({ body: { goalMin } })
						.then(refresh)
						.catch((e) => toast.error(problemMessage(e)))
				}
			>
				Start fast
			</Button>
		</section>
	);
}

const local = (iso: string | null) => (iso ? format(new Date(iso), "yyyy-MM-dd'T'HH:mm") : "");

/** Start and end of a fast; an empty end leaves a running fast running. */
function FastTimesForm({ fast, onDone }: { fast: Fast; onDone: () => void }) {
	const refresh = useRefreshFasts();
	const update = useUpdateFast();
	const [start, setStart] = useState(local(fast.startsAt));
	const [end, setEnd] = useState(local(fast.endsAt));
	const [error, setError] = useState<string>();
	return (
		<div className="grid gap-3">
			<form
				className="flex flex-wrap items-end gap-3"
				onSubmit={(e) => {
					e.preventDefault();
					update
						.mutateAsync({
							path: { id: fast.id },
							body: {
								startsAt: new Date(start).toISOString(),
								...(end && { endsAt: new Date(end).toISOString() }),
							},
						})
						.then(refresh)
						.then(onDone)
						.catch((err) => setError(problemMessage(err)));
				}}
			>
				<div className="grid gap-1.5">
					<Label htmlFor={`fs-${fast.id}`}>Start</Label>
					<Input id={`fs-${fast.id}`} type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
				</div>
				<div className="grid gap-1.5">
					<Label htmlFor={`fe-${fast.id}`}>End</Label>
					<Input id={`fe-${fast.id}`} type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
				</div>
				<Button type="submit" disabled={update.isPending}>
					Save
				</Button>
				<Button type="button" variant="ghost" onClick={onDone}>
					Cancel
				</Button>
			</form>
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
		</div>
	);
}

function HistoryRow({ fast, now }: { fast: Fast; now: Date }) {
	const refresh = useRefreshFasts();
	const remove = useDeleteFast();
	const [editing, setEditing] = useState(false);
	const when = format(new Date(fast.startsAt), "EEE d MMM HH:mm");
	const planned = plannedMin(fast);
	const hit = goalHit(fast, now);

	if (editing)
		return (
			<li className="rounded-lg bg-card p-4">
				<FastTimesForm fast={fast} onDone={() => setEditing(false)} />
			</li>
		);

	return (
		<li className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm">
			{/* Date over length: keeps the badge and both buttons on one line at phone width. */}
			<div className="mr-auto min-w-0">
				<p className="truncate text-xs text-muted-foreground">{when}</p>
				<p className="truncate tabular-nums text-cream-100">
					{hoursText(elapsedMin(fast, now))}
					{planned !== null && <span className="text-muted-foreground"> of {hoursText(planned)} planned</span>}
				</p>
			</div>
			<span
				className={cn(
					"shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
					hit ? "bg-tide-soft text-tide" : "bg-amber-soft text-amber",
				)}
			>
				{hit ? "Goal hit" : "Goal missed"}
			</span>
			<Button variant="ghost" size="icon-lg" aria-label={`Edit fast from ${when}`} onClick={() => setEditing(true)}>
				<Pencil />
			</Button>
			<Button
				variant="ghost"
				size="icon-lg"
				aria-label={`Delete fast from ${when}`}
				onClick={() =>
					remove
						.mutateAsync({ path: { id: fast.id } })
						.then(refresh)
						.catch((e) => toast.error(problemMessage(e)))
				}
			>
				<Trash2 />
			</Button>
		</li>
	);
}
