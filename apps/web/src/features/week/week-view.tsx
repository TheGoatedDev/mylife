import {
	type Block,
	useGetSettingsSuspense,
	useListBlockTypesSuspense,
	useListBusyEventsSuspense,
	useListRuleViolationsSuspense,
} from "@mylife/api-client";
import { Link } from "@tanstack/react-router";
import { addDays, addMinutes, format, formatISO, getISOWeek, isSameDay, set } from "date-fns";
import { ChevronLeft, ChevronRight, Plus, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { kindStyle } from "@/features/block-types/kind";
import { cn } from "@/lib/utils";
import { BlockEditor, type Editing } from "./block-editor";
import { plannedHours } from "./grid-math";
import { Moon } from "./moon";
import { useWeekBlocks, weekRange } from "./use-week-blocks";
import { WeekGrid } from "./week-grid";
import { awakeLength, gridRange, weekDays, weekdayKeys, weekTitle } from "./week-math";

const iso = (d: Date) => formatISO(d, { representation: "date" });
const hours = (n: number) =>
	Number.isInteger(n) ? `${n}` : `${Math.floor(n)}:${String(Math.round((n % 1) * 60)).padStart(2, "0")}`;
const HOUR_PX = 44; // keep in step with --hour in styles.css

export function WeekView({ weekParam, today = new Date() }: { weekParam?: string; today?: Date }) {
	const { data: settings } = useGetSettingsSuspense();
	const { data: typeList } = useListBlockTypesSuspense();
	const days = weekDays(weekParam, today);
	const first = days[0] as Date;
	const last = days[6] as Date;
	const { blocks, create, update, remove } = useWeekBlocks(first);
	const { data: busyList } = useListBusyEventsSuspense({ query: weekRange(first) });
	const { data: violations } = useListRuleViolationsSuspense({ query: weekRange(first) });
	const warned = new Set(violations.data.flatMap((v) => v.blockIds));
	const busy = busyList.data
		.filter((b) => !b.allDay)
		.map((b) => ({ start: new Date(b.startsAt), end: new Date(b.endsAt) }));
	// All-day busy dates are UTC midnights: compare calendar dates, not instants.
	const allDayBusy = (d: Date) =>
		busyList.data.some((b) => b.allDay && b.startsAt.slice(0, 10) <= iso(d) && iso(d) < b.endsAt.slice(0, 10));
	const types = new Map(typeList.data.map((t) => [t.id, t]));
	const [placeTypeId, setPlaceTypeId] = useState<string>();
	const placeType = types.get(placeTypeId ?? "") ?? typeList.data[0];
	const [editing, setEditing] = useState<Editing | null>(null);

	const { start, end } = gridRange(settings.awakeHours);
	const grid = { startHour: start, endHour: end, hourPx: HOUR_PX };
	const spans = blocks.map((b) => ({ start: new Date(b.startsAt), end: new Date(b.endsAt) }));
	const awakeOf = (d: Date) =>
		awakeLength(settings.awakeHours[weekdayKeys[(d.getDay() + 6) % 7] as (typeof weekdayKeys)[number]]);

	const openBlock = (b: Block, el: HTMLElement) =>
		setEditing({
			id: b.id,
			blockTypeId: b.blockTypeId,
			span: { start: new Date(b.startsAt), end: new Date(b.endsAt) },
			anchor: el.getBoundingClientRect(),
			returnFocus: el,
		});
	const openNew = (el: HTMLElement) => {
		if (!placeType) return;
		const day = days.find((d) => isSameDay(d, today)) ?? first;
		const startAt = set(day, { hours: Math.max(start, 9), minutes: 0, seconds: 0, milliseconds: 0 });
		setEditing({
			blockTypeId: placeType.id,
			span: { start: startAt, end: addMinutes(startAt, placeType.defaultDurationMin) },
			anchor: el.getBoundingClientRect(),
			returnFocus: el,
		});
	};

	const todayBlocks = blocks
		.filter((b) => isSameDay(new Date(b.startsAt), today))
		.map((b) => ({ id: b.id, startsAt: b.startsAt, type: types.get(b.blockTypeId) }))
		.concat(
			busy
				.filter((b) => isSameDay(b.start, today))
				.map((b) => ({ id: `busy-${b.start.toISOString()}`, startsAt: b.start.toISOString(), type: undefined })),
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
			</header>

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
				<div className="flex items-center gap-3">
					<Moon fraction={todayPlanned / awakeOf(today)} size={32} />
					<div>
						<p className="text-lg font-semibold text-cream-100">{format(today, "EEE d MMMM")}</p>
						<p className="text-xs text-muted-foreground">
							{hours(todayPlanned)} h planned of {hours(awakeOf(today))} h
						</p>
					</div>
				</div>
				{allDayBusy(today) && <p className="text-sm text-cream-400">Busy all day (Proton)</p>}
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
										className={cn("size-2.5 rounded-full", t ? kindStyle[t.kind].swatch : "bg-night-600")}
										aria-hidden
									/>
									<span className={cn("font-medium", t ? "text-cream-100" : "text-cream-400")}>
										{t?.name ?? "Busy"}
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
						const awake = awakeOf(d);
						return (
							<div
								key={iso(d)}
								className={cn(
									"flex h-13 items-center gap-2 font-semibold text-cream-400",
									isSameDay(d, today) && "text-tide",
								)}
							>
								<Moon fraction={planned / awake} label={`${hours(planned)} of ${hours(awake)} awake hours planned`} />
								<div>
									{format(d, "EEE d")}
									<small
										className={cn(
											"block text-2xs font-normal text-muted-foreground",
											isSameDay(d, today) && "text-cream-400",
										)}
									>
										{hours(planned)} / {hours(awake)} h
									</small>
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
					warned={warned}
					types={types}
					placeType={placeType}
					onCreate={(span) => placeType && create(placeType.id, span)}
					onChange={(id, span) => update(id, { startsAt: span.start.toISOString(), endsAt: span.end.toISOString() })}
					onOpen={openBlock}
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
				onDelete={remove}
				onSave={(blockTypeId, span) => {
					if (editing?.id)
						update(editing.id, { blockTypeId, startsAt: span.start.toISOString(), endsAt: span.end.toISOString() });
					else create(blockTypeId, span);
				}}
			/>
		</div>
	);
}
