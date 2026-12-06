import {
	type Block,
	type BlockType,
	type Event,
	type Plan,
	type PlanModeKey,
	useAcceptPlan,
	useGetSettingsSuspense,
	useListBlockTypesSuspense,
	useListBusyEventsSuspense,
	useListClashesSuspense,
	useListFastsSuspense,
	useListRuleViolationsSuspense,
	usePreviewPlan,
} from "@mylife/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { addDays, addMinutes, format, formatISO, getISOWeek, isSameDay, set } from "date-fns";
import { CalendarRange, Check, ChevronLeft, ChevronRight, Plus, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { kindStyle } from "@/features/block-types/kind";
import { FastChip } from "@/features/fasting/fast-chip";
import { useNow } from "@/features/fasting/fast-math";
import { problemMessage, problemOf } from "@/lib/problem";
import { cn } from "@/lib/utils";
import { BlockEditor, type Editing } from "./block-editor";
import { fastStrip, plannedHours } from "./grid-math";
import { Moon } from "./moon";
import { type Span, useWeekBlocks, weekRange } from "./use-week-blocks";
import { useWeekEvents } from "./use-week-events";
import { WeekGrid } from "./week-grid";
import { awakeLength, gridRange, weekDays, weekdayKeys, weekTitle } from "./week-math";

const iso = (d: Date) => formatISO(d, { representation: "date" });
const hours = (n: number) =>
	Number.isInteger(n) ? `${n}` : `${Math.floor(n)}:${String(Math.round((n % 1) * 60)).padStart(2, "0")}`;
const HOUR_PX = 44; // keep in step with --hour in styles.css
/** "Event" in the place picker: drawn like a block type, saved as a one-off event. */
const EVENT_TYPE: BlockType = {
	id: "event",
	name: "Event",
	kind: "mind",
	defaultDurationMin: 60,
	notify: true,
	notifyLeadMin: 10,
	eating: false,
	createdAt: "",
	updatedAt: "",
};

export function WeekView({ weekParam, today = new Date() }: { weekParam?: string; today?: Date }) {
	const { data: settings } = useGetSettingsSuspense();
	const { data: typeList } = useListBlockTypesSuspense();
	const days = weekDays(weekParam, today);
	const first = days[0] as Date;
	const last = days[6] as Date;
	const { blocks, create, update, remove, markDone, unmarkDone } = useWeekBlocks(first);
	const weekEvents = useWeekEvents(first);
	const { data: busyList } = useListBusyEventsSuspense({ query: weekRange(first) });
	const { data: violations } = useListRuleViolationsSuspense({ query: weekRange(first) });
	const warned = new Set(violations.data.flatMap((v) => v.blockIds));
	const { data: clashes } = useListClashesSuspense({ query: weekRange(first) });
	const fixable = clashes.data.filter((c) => c.fixable).length;
	const now = useNow();
	const { data: fastList } = useListFastsSuspense({ query: weekRange(first) });
	const savedFasts = fastList.data.map((f) => ({ id: f.id, ...fastStrip(f, now) }));

	// "Plan week": a preview is shown over the week until it is accepted or discarded (or the week changes).
	const queryClient = useQueryClient();
	const [planState, setPlan] = useState<Plan | null>(null);
	const plan = planState?.week === iso(first) ? planState : null;
	const preview = usePreviewPlan();
	const accept = useAcceptPlan();
	const runPreview = (mode: PlanModeKey = "rest") =>
		preview
			.mutateAsync({ body: { week: iso(first), mode } })
			.then(setPlan)
			.catch((e) => toast.error(problemMessage(e, "Couldn't plan the week.")));
	const acceptPlan = (p: Plan) =>
		accept
			.mutateAsync({ body: { week: p.week, mode: p.mode, planHash: p.planHash } })
			.then(async (r) => {
				setPlan(null);
				await Promise.all([
					queryClient.invalidateQueries({ queryKey: [{ url: "/v1/blocks" }] }),
					queryClient.invalidateQueries({ queryKey: [{ url: "/v1/rule-violations" }] }),
					queryClient.invalidateQueries({ queryKey: [{ url: "/v1/clashes" }] }),
					queryClient.invalidateQueries({ queryKey: [{ url: "/v1/fasts" }] }),
				]);
				toast.success(`Plan saved: ${r.placed} blocks${r.fasts ? `, ${r.fasts} fasts` : ""}`);
			})
			.catch((e) => {
				toast.error(problemMessage(e, "Couldn't save the plan."));
				if (problemOf(e)?.code === "plan_changed") void runPreview(p.mode);
			});
	// Mid-week the planner keeps what's past and plans from now.
	const thisWeek = days.some((d) => isSameDay(d, today));
	const replaced = new Set(plan?.removed ?? []);
	const ghosts = (plan?.proposed ?? []).map((p) => ({ ...p, start: new Date(p.startsAt), end: new Date(p.endsAt) }));
	// In a preview, fasts the plan replaces drop out and its new ones show dashed.
	const fasts = plan
		? [
				...savedFasts.filter((f) => !plan.removedFasts.includes(f.id)),
				...plan.proposedFasts.map((f) => ({
					id: `ghost-${f.startsAt}`,
					planned: { start: new Date(f.startsAt), end: new Date(f.endsAt) },
					actual: null,
					ghost: true,
				})),
			]
		: savedFasts;
	const busy = busyList.data
		.filter((b) => !b.allDay)
		.map((b) => ({ start: new Date(b.startsAt), end: new Date(b.endsAt), title: b.title }));
	// All-day busy dates are UTC midnights: compare calendar dates, not instants.
	const allDayBusy = (d: Date) =>
		busyList.data.some((b) => b.allDay && b.startsAt.slice(0, 10) <= iso(d) && iso(d) < b.endsAt.slice(0, 10));
	const types = new Map(typeList.data.map((t) => [t.id, t]));
	const [placeTypeId, setPlaceTypeId] = useState<string>();
	// Defaults to a one-off event; with no block types yet the toolbar shows the "make one" hint instead.
	const placeType = typeList.data.length ? (types.get(placeTypeId ?? "") ?? EVENT_TYPE) : undefined;
	const [editing, setEditing] = useState<Editing | null>(null);

	const { start, end } = gridRange(settings.awakeHours);
	const grid = { startHour: start, endHour: end, hourPx: HOUR_PX };
	const spans = blocks.map((b) => ({ start: new Date(b.startsAt), end: new Date(b.endsAt) }));
	const planSpans = plan
		? [
				...blocks
					.filter((b) => !replaced.has(b.id))
					.map((b) => ({ start: new Date(b.startsAt), end: new Date(b.endsAt) })),
				...ghosts,
			]
		: spans;
	const awakeOf = (d: Date) =>
		awakeLength(settings.awakeHours[weekdayKeys[(d.getDay() + 6) % 7] as (typeof weekdayKeys)[number]]);

	const openBlock = (b: Block, el: HTMLElement) =>
		setEditing({
			kind: "block",
			id: b.id,
			blockTypeId: b.blockTypeId,
			doneAt: b.doneAt,
			kcal: b.kcal,
			span: { start: new Date(b.startsAt), end: new Date(b.endsAt) },
			anchor: el,
			returnFocus: el,
		});
	const openEvent = (ev: Event, el: HTMLElement) =>
		setEditing({
			kind: "event",
			id: ev.id,
			title: ev.title,
			remind: ev.remind,
			span: { start: new Date(ev.startsAt), end: new Date(ev.endsAt) },
			anchor: el,
			returnFocus: el,
		});
	const newEvent = (span: Span, anchor: { getBoundingClientRect(): DOMRect }, returnFocus?: HTMLElement) =>
		setEditing({ kind: "event", title: "Event", remind: true, span, anchor, returnFocus });
	const openNew = (el: HTMLElement) => {
		if (!placeType) return;
		const day = days.find((d) => isSameDay(d, today)) ?? first;
		const startAt = set(day, { hours: Math.max(start, 9), minutes: 0, seconds: 0, milliseconds: 0 });
		const span = { start: startAt, end: addMinutes(startAt, placeType.defaultDurationMin) };
		if (placeType === EVENT_TYPE) return newEvent(span, el, el);
		setEditing({ kind: "block", blockTypeId: placeType.id, span, anchor: el, returnFocus: el });
	};

	const todayBlocks = blocks
		.filter((b) => isSameDay(new Date(b.startsAt), today))
		.map((b) => ({
			id: b.id,
			startsAt: b.startsAt,
			type: types.get(b.blockTypeId),
			title: undefined as string | undefined,
			busy: false,
		}))
		.concat(
			busy
				.filter((b) => isSameDay(b.start, today))
				.map((b) => ({
					id: `busy-${b.start.toISOString()}`,
					startsAt: b.start.toISOString(),
					type: undefined,
					title: b.title,
					busy: true,
				})),
			weekEvents.events
				.filter((e) => isSameDay(new Date(e.startsAt), today))
				.map((e) => ({ id: e.id, startsAt: e.startsAt, type: undefined, title: e.title, busy: false })),
		)
		.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
	const todayPlanned = plannedHours(spans, today);

	return (
		<div className="flex min-w-0 flex-1 flex-col px-4 pt-6 pb-8 md:px-6">
			<header className="mb-4 hidden flex-wrap items-center gap-2 md:flex">
				<h1 className="mr-auto text-xl font-semibold tracking-tight text-cream-100">
					{weekTitle(first, last)}
					<span className="ml-2.5 text-base font-normal text-muted-foreground">Week {getISOWeek(first)}</span>
				</h1>
				<Button asChild variant="outline" size="icon-lg" aria-label="Previous week">
					<Link to="/" search={{ week: iso(addDays(first, -7)) }}>
						<ChevronLeft />
					</Link>
				</Button>
				<Button asChild variant="outline" size="lg">
					<Link to="/" search={{}}>
						Today
					</Link>
				</Button>
				<Button asChild variant="outline" size="icon-lg" aria-label="Next week">
					<Link to="/" search={{ week: iso(addDays(first, 7)) }}>
						<ChevronRight />
					</Link>
				</Button>
				<FastChip />
				<Button size="lg" onClick={() => runPreview()} disabled={preview.isPending}>
					<CalendarRange />
					{preview.isPending ? "Planning…" : thisWeek ? "Plan rest of week" : "Plan week"}
				</Button>
			</header>

			{fixable > 0 && !plan && (
				<div
					role="status"
					className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-amber-soft px-4 py-2.5 text-cream-100"
				>
					<TriangleAlert className="size-4 shrink-0 text-amber" aria-hidden />
					<p className="mr-auto">
						{fixable === 1 ? "1 planned block clashes" : `${fixable} planned blocks clash`} with an event or busy time.
					</p>
					<Button onClick={() => runPreview("clashes")} disabled={preview.isPending}>
						{preview.isPending ? "Planning…" : "Fix clashes"}
					</Button>
				</div>
			)}

			{plan && (
				<section aria-label="Plan preview" className="mb-4 grid gap-2">
					<div
						role="status"
						className="flex flex-wrap items-center gap-3 rounded-lg bg-tide-soft px-4 py-2.5 text-cream-100"
					>
						<p className="mr-auto">
							<b className="font-semibold">Preview{thisWeek && ` from ${format(today, "EEE HH:mm")}`}.</b>{" "}
							{plan.proposed.length} blocks added, {plan.removed.length} replaced, {plan.unfit.length} didn't fit
							{plan.proposedFasts.length > 0 && `, ${plan.proposedFasts.length} fasts planned`}. Nothing is saved yet.
						</p>
						<Button variant="ghost" onClick={() => setPlan(null)}>
							Discard
						</Button>
						<Button onClick={() => acceptPlan(plan)} disabled={accept.isPending}>
							<Check />
							{accept.isPending ? "Saving…" : "Accept plan"}
						</Button>
					</div>
					{plan.unfit.length > 0 && (
						<ul aria-label="Didn't fit" className="grid gap-1.5">
							{plan.unfit.map((u) => (
								<li
									key={u.ruleId + u.message}
									className="flex items-center gap-2.5 rounded-md bg-amber-soft px-3 py-2 text-sm text-cream-100"
								>
									<TriangleAlert className="size-4 shrink-0 text-amber" aria-hidden />
									{u.message}
								</li>
							))}
						</ul>
					)}
				</section>
			)}

			{violations.data.length > 0 && (
				<section aria-labelledby="warnings-heading" className="mb-4">
					<h2 id="warnings-heading" className="sr-only">
						Rule warnings
					</h2>
					<ul className="grid gap-1.5">
						{violations.data.map((v) => (
							<li
								key={`${v.ruleType}-${v.blockIds.join("-")}-${v.message}`}
								className="flex items-center gap-2.5 rounded-md bg-amber-soft px-3 py-2 text-sm text-cream-100"
							>
								<TriangleAlert className="size-4 shrink-0 text-amber" aria-hidden />
								{v.message}
							</li>
						))}
					</ul>
				</section>
			)}

			<div className="mb-3 hidden items-center gap-3 md:flex">
				{placeType ? (
					<>
						<span id="place-label" className="text-sm text-muted-foreground">
							Drag on the grid to place
						</span>
						<Select value={placeType.id} onValueChange={setPlaceTypeId}>
							<SelectTrigger aria-labelledby="place-label" className="w-48">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{typeList.data.map((t) => (
									<SelectItem key={t.id} value={t.id}>
										<span className={cn("size-2.5 rounded-full", kindStyle[t.kind].swatch)} aria-hidden />
										{t.name}
									</SelectItem>
								))}
								<SelectItem value={EVENT_TYPE.id}>
									<span className="size-2.5 rounded-full border-[1.5px] border-cream-100" aria-hidden />
									Event (one-off)
								</SelectItem>
							</SelectContent>
						</Select>
						<Button variant="outline" onClick={(e) => openNew(e.currentTarget)}>
							<Plus />
							Add block
						</Button>
					</>
				) : (
					<p className="text-sm text-muted-foreground">
						No block types yet.{" "}
						<Link to="/block-types" className="font-semibold text-tide underline-offset-4 hover:underline">
							Make one
						</Link>{" "}
						to start placing blocks.
					</p>
				)}
			</div>

			<section aria-label="Today" className="grid gap-4 md:hidden">
				<FastChip className="justify-self-start" />
				<div className="flex items-center gap-3">
					<Moon fraction={todayPlanned / awakeOf(today)} size={32} />
					<div>
						<p className="text-lg font-semibold text-cream-100">{format(today, "EEE d MMMM")}</p>
						<p className="text-xs text-muted-foreground">
							{hours(todayPlanned)} h planned of {hours(awakeOf(today))} h
						</p>
					</div>
				</div>
				{allDayBusy(today) && <p className="text-sm text-cream-400">Busy all day</p>}
				{todayBlocks.length ? (
					<ul className="grid">
						{todayBlocks.map((b) => {
							const t = b.type;
							return (
								<li
									key={b.id}
									className="grid grid-cols-[48px_10px_1fr] items-center gap-2.5 border-b py-2.5 last:border-0"
								>
									<time className="text-xs text-muted-foreground">{format(new Date(b.startsAt), "HH:mm")}</time>
									<span
										className={cn(
											"size-2.5 rounded-full",
											t ? kindStyle[t.kind].swatch : b.busy ? "bg-night-600" : "border-[1.5px] border-cream-100",
										)}
										aria-hidden
									/>
									<span className={cn("font-medium", b.busy ? "text-cream-400" : "text-cream-100")}>
										{t?.name ?? b.title ?? "Busy"}
									</span>
								</li>
							);
						})}
					</ul>
				) : (
					<p className="rounded-lg bg-night-900 px-4 py-6 text-sm text-muted-foreground">Nothing planned today.</p>
				)}
			</section>

			<div className="hidden md:block">
				<div className="grid grid-cols-[44px_repeat(7,minmax(0,1fr))] gap-x-1.5">
					<div />
					{days.map((d) => {
						const planned = plannedHours(spans, d);
						const proposed = plannedHours(planSpans, d);
						const delta = proposed - planned;
						const awake = awakeOf(d);
						return (
							<div
								key={iso(d)}
								className={cn(
									"flex h-13 items-center gap-2 font-semibold text-cream-400",
									isSameDay(d, today) && "text-tide",
								)}
							>
								<Moon fraction={proposed / awake} label={`${hours(proposed)} of ${hours(awake)} awake hours planned`} />
								<div>
									{format(d, "EEE d")}
									<small
										className={cn(
											"block text-2xs font-normal text-muted-foreground",
											isSameDay(d, today) && "text-cream-400",
										)}
									>
										{hours(proposed)} / {hours(awake)} h
									</small>
									{plan && (
										<small
											className={cn(
												"block min-h-[1.25em] text-2xs font-semibold",
												delta < 0 ? "text-amber" : "text-tide",
											)}
										>
											{delta ? `${delta > 0 ? "+" : "−"}${hours(Math.abs(delta))}` : ""}
										</small>
									)}
								</div>
							</div>
						);
					})}
				</div>
				{days.some(allDayBusy) && (
					<div className="mb-1 grid grid-cols-[44px_repeat(7,minmax(0,1fr))] gap-x-1.5">
						<span className="self-center text-right text-2xs text-cream-600">all day</span>
						{days.map((d) => (
							<div key={iso(d)} className="h-5">
								{allDayBusy(d) && (
									<p className="h-full rounded-sm bg-[repeating-linear-gradient(135deg,var(--night-600)_0_3px,var(--night-700)_3px_7px)] px-1.5 text-2xs leading-5 font-semibold text-cream-400">
										Busy all day<span className="sr-only">, {format(d, "EEEE d MMMM")}</span>
									</p>
								)}
							</div>
						))}
					</div>
				)}
				<WeekGrid
					days={days}
					today={today}
					grid={grid}
					blocks={blocks}
					busy={busy}
					events={weekEvents.events}
					warned={warned}
					ghosts={ghosts}
					replaced={replaced}
					fasts={fasts}
					types={types}
					placeType={placeType}
					onCreate={(span, at) => {
						if (placeType === EVENT_TYPE) newEvent(span, { getBoundingClientRect: () => at });
						else if (placeType) create(placeType.id, span);
					}}
					onChange={(id, span) => update(id, { startsAt: span.start.toISOString(), endsAt: span.end.toISOString() })}
					onOpen={openBlock}
					onOpenEvent={openEvent}
				/>
				{blocks.length === 0 && placeType && (
					<p className="mt-6 text-sm text-muted-foreground">
						Nothing planned this week yet. Drag on the grid to add a block.
					</p>
				)}
			</div>

			<BlockEditor
				editing={editing}
				types={typeList.data}
				onClose={() => setEditing(null)}
				onDone={markDone}
				onUndone={unmarkDone}
				onDelete={(e) => {
					if (!e.id) return;
					if (e.kind === "event") weekEvents.remove(e.id);
					else remove(e.id);
				}}
				onSave={(r) => {
					const times = { startsAt: r.span.start.toISOString(), endsAt: r.span.end.toISOString() };
					if (r.kind === "event") {
						if (editing?.id) weekEvents.update(editing.id, { title: r.title, remind: r.remind, ...times });
						else weekEvents.create(r.title, r.span, r.remind);
					} else if (editing?.id) update(editing.id, { blockTypeId: r.blockTypeId, ...times });
					else create(r.blockTypeId, r.span);
				}}
			/>
		</div>
	);
}
