import type { Block, BlockType, Event } from "@mylife/api-client";
import { differenceInMinutes, format, formatISO, isSameDay, startOfDay } from "date-fns";
import { Bell, Check, Pin } from "lucide-react";
import { type PointerEvent, useRef, useState } from "react";
import { kindStyle } from "@/features/block-types/kind";
import { cn } from "@/lib/utils";
import { clamp, drawn, type Grid, minuteAt, moved, placeInDay, resized } from "./grid-math";
import type { Span } from "./use-week-blocks";

type Drag =
	| { mode: "create"; day: number; from: number; to: number; moved: boolean }
	| { mode: "move"; id: string; day: number; top: number; offset: number; moved: boolean }
	| { mode: "resize"; id: string; to: number; moved: boolean };

export type GridProps = {
	days: Date[];
	today: Date;
	grid: Grid;
	blocks: Block[];
	/** Timed busy time from connected calendars (titled when shared): drawn over blocks, not interactive. */
	busy: (Span & { title?: string })[];
	/** One-off events: drawn over blocks; click opens the editor. */
	events: Event[];
	/** Ids of blocks that break a rule: drawn with an amber ring. */
	warned: Set<string>;
	/** "Plan week" preview: blocks the plan would add (drawn as dashed ghosts) and ids it would replace. */
	ghosts?: (Span & { blockTypeId: string; stacked: boolean })[];
	replaced?: Set<string>;
	/** Fasts as a thin strip on each day's left edge: plan faint, actual solid. */
	fasts?: { id: string; planned: Span | null; actual: Span | null; ghost?: boolean }[];
	types: Map<string, BlockType>;
	/** Type used when drawing a new block; undefined when the owner has none yet. */
	placeType?: BlockType;
	/** `at`: where the new block was drawn, for anchoring an editor to it. */
	onCreate: (span: Span, at: DOMRect) => void;
	onChange: (id: string, span: Span) => void;
	onOpen: (block: Block, el: HTMLElement) => void;
	onOpenEvent: (event: Event, el: HTMLElement) => void;
};

/** Optimistic blocks carry a temporary id until the API answers. */
const isPending = (b: Pick<Block, "id">) => b.id.startsWith("tmp-");
const spanOf = (b: Block): Span => ({ start: new Date(b.startsAt), end: new Date(b.endsAt) });
const time = (d: Date) => format(d, "HH:mm");

export function WeekGrid({
	days,
	today,
	grid,
	blocks,
	busy,
	events,
	warned,
	ghosts = [],
	replaced = new Set(),
	fasts = [],
	types,
	placeType,
	onCreate,
	onChange,
	onOpen,
	onOpenEvent,
}: GridProps) {
	const colEls = useRef<(HTMLElement | null)[]>([]);
	const [drag, setDrag] = useState<Drag | null>(null);
	const rows = grid.endHour - grid.startHour;

	/** Day column and minute under the pointer. */
	const hit = (e: PointerEvent) => {
		const rects = colEls.current.map((c) => c?.getBoundingClientRect());
		let day = rects.findIndex((r) => r && e.clientX >= r.left && e.clientX < r.right);
		if (day < 0) day = e.clientX < (rects[0]?.left ?? 0) ? 0 : days.length - 1;
		const rect = rects[day] as DOMRect;
		return { day, min: minuteAt(e.clientY - rect.top, grid) };
	};

	const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
		if (e.button !== 0) return;
		const target = e.target as HTMLElement;
		if (target.closest("[data-event-id]")) return; // events open on click; they don't drag
		const el = target.closest<HTMLElement>("[data-block-id]");
		const { day, min } = hit(e);
		if (el) {
			const block = blocks.find((b) => b.id === el.dataset.blockId);
			// A block still being saved has no real id yet: moving or editing it would target a missing block.
			if (!block || isPending(block)) return;
			const start = differenceInMinutes(new Date(block.startsAt), startOfDay(new Date(block.startsAt)));
			setDrag(
				target.closest("[data-resize]")
					? { mode: "resize", id: block.id, to: min, moved: false }
					: { mode: "move", id: block.id, day, top: start, offset: min - start, moved: false },
			);
		} else if (target.closest("[data-day]")) {
			setDrag({ mode: "create", day, from: min, to: min, moved: false });
		} else return;
		e.currentTarget.setPointerCapture(e.pointerId);
		e.preventDefault();
	};

	const onPointerMove = (e: PointerEvent) => {
		if (!drag) return;
		// Done blocks are locked: they open on click but never move or resize.
		if (drag.mode !== "create" && blocks.find((b) => b.id === drag.id)?.doneAt) return;
		const { day, min } = hit(e);
		if (drag.mode === "create" && (min !== drag.to || day !== drag.day))
			setDrag({ ...drag, to: min, moved: drag.moved || min !== drag.from });
		if (drag.mode === "move") {
			const top = clamp(min - drag.offset, grid.startHour * 60, grid.endHour * 60 - 15);
			if (top !== drag.top || day !== drag.day) setDrag({ ...drag, day, top, moved: true });
		}
		if (drag.mode === "resize" && min !== drag.to) setDrag({ ...drag, to: min, moved: true });
	};

	const onPointerUp = (e: PointerEvent) => {
		if (!drag) return;
		setDrag(null);
		const span = previewSpan(drag);
		if (drag.mode === "create" && span) {
			const col = colEls.current[drag.day]?.getBoundingClientRect();
			const place = col && placeInDay(span.start, span.end, days[drag.day] as Date, grid);
			onCreate(span, col && place ? new DOMRect(col.x, col.y + place.top, col.width, place.height) : new DOMRect());
		}
		if (drag.mode !== "create") {
			const block = blocks.find((b) => b.id === drag.id);
			// Pointer capture makes the grid the event target, so find the block's own element.
			const el = (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-block-id="${drag.id}"]`);
			if (!block) return;
			if (!drag.moved) onOpen(block, el ?? (e.currentTarget as HTMLElement));
			else if (span) onChange(block.id, span);
		}
	};

	const previewSpan = (d: Drag): Span | undefined => {
		const day = days[d.mode === "resize" ? 0 : d.day] as Date;
		if (d.mode === "create") return placeType && drawn(day, d.from, d.to, placeType.defaultDurationMin);
		const block = blocks.find((b) => b.id === d.id);
		if (!block) return;
		return d.mode === "move" ? moved(spanOf(block), day, d.top) : resized(spanOf(block), d.to);
	};

	const preview = drag && previewSpan(drag);
	const shown = blocks.map((b) =>
		drag && drag.mode !== "create" && drag.id === b.id && preview ? { ...b, span: preview } : { ...b, span: spanOf(b) },
	);

	return (
		<div
			className="grid touch-none select-none grid-cols-[44px_repeat(7,minmax(0,1fr))] gap-x-1.5"
			onPointerDown={onPointerDown}
			onPointerMove={onPointerMove}
			onPointerUp={onPointerUp}
			onPointerCancel={() => setDrag(null)}
		>
			<div className="relative" style={{ height: `calc(var(--hour) * ${rows})` }}>
				{Array.from({ length: rows }, (_, i) => grid.startHour + i).map((hour) => (
					<span
						key={hour}
						className="absolute right-1.5 -translate-y-[7px] text-2xs text-cream-600"
						style={{ top: `calc(var(--hour) * ${hour - grid.startHour})` }}
					>
						{String(hour).padStart(2, "0")}:00
					</span>
				))}
			</div>
			{days.map((day, i) => {
				const inDay = shown
					.map((b) => ({ b, place: placeInDay(b.span.start, b.span.end, day, grid) }))
					.filter((x): x is { b: (typeof shown)[number]; place: { top: number; height: number } } => Boolean(x.place))
					.sort((x, y) => byStartThenLongest(x.b.span, y.b.span));
				const busyIn = busy.flatMap((s) => {
					const place = placeInDay(s.start, s.end, day, grid);
					return place ? [{ s, place }] : [];
				});
				const eventsIn = events.flatMap((ev) => {
					const start = new Date(ev.startsAt);
					const end = new Date(ev.endsAt);
					const place = placeInDay(start, end, day, grid);
					return place ? [{ ev, start, end, place }] : [];
				});
				const cols = columnLayout([
					...inDay.map(({ b, place }) => ({ key: `b-${b.id}`, ...place })),
					...busyIn.map(({ s, place }) => ({ key: `busy-${s.start.toISOString()}`, ...place })),
					...eventsIn.map(({ ev, place }) => ({ key: `e-${ev.id}`, ...place })),
				]);
				return (
					<section
						key={formatISO(day)}
						ref={(el) => {
							colEls.current[i] = el;
						}}
						data-day={i}
						aria-label={format(day, "EEEE d MMMM")}
						className={cn(
							"relative cursor-crosshair bg-[repeating-linear-gradient(to_bottom,var(--night-700)_0_1px,transparent_1px_var(--hour))]",
							!placeType && "cursor-default",
						)}
						style={{ height: `calc(var(--hour) * ${rows})` }}
					>
						{ghosts.map((g) => {
							const place = placeInDay(g.start, g.end, day, grid);
							const type = types.get(g.blockTypeId);
							if (!place) return null;
							return (
								<div
									key={`ghost-${g.blockTypeId}-${g.start.toISOString()}`}
									className={cn(
										"pointer-events-none absolute right-0 left-[7px] z-10 overflow-hidden rounded-sm bg-tide-soft px-1.5 py-0.5 text-2xs leading-tight text-cream-100 outline-[1.5px] outline-tide outline-dashed -outline-offset-[1.5px] motion-safe:animate-in motion-safe:fade-in",
										g.stacked && "left-[44%]",
									)}
									style={{ top: place.top, height: place.height - 2 }}
								>
									{differenceInMinutes(g.end, g.start) < 30 ? (
										<span className="sr-only">
											Planned: {type?.name ?? "Block"} {time(g.start)}–{time(g.end)}
										</span>
									) : (
										<>
											<span className="sr-only">Planned: </span>
											<strong className="block truncate font-semibold">{type?.name ?? "Block"}</strong>{" "}
											<span className="block truncate">
												{time(g.start)}–{time(g.end)}
											</span>
										</>
									)}
								</div>
							);
						})}
						{fasts.flatMap((f) =>
							(["planned", "actual"] as const).map((part) => {
								const span = f[part];
								const place = span && placeInDay(span.start, span.end, day, grid);
								if (!span || !place) return null;
								const label = `${f.ghost ? "Plan adds fast" : `Fast ${part === "planned" ? "planned" : "so far"}`} ${format(span.start, "EEE HH:mm")}–${format(span.end, "EEE HH:mm")}`;
								return (
									<div
										key={`fast-${f.id}-${part}`}
										title={label}
										data-fast={part}
										className={cn(
											// In its own gutter left of blocks, busy time and events (they start at FAST_GUTTER).
											"absolute left-0 z-[4] w-[5px] rounded-full",
											part === "actual"
												? "bg-tide shadow-[0_0_6px_var(--tide)]"
												: f.ghost
													? "z-10 bg-[repeating-linear-gradient(to_bottom,var(--tide)_0_6px,transparent_6px_10px)]"
													: "bg-tide/55",
										)}
										style={{ top: place.top, height: place.height }}
									>
										<span className="sr-only">{label}</span>
									</div>
								);
							}),
						)}
						{busyIn.map(({ s, place }) => {
							const short = differenceInMinutes(s.end, s.start) <= 45;
							return (
								<div
									key={`busy-${s.start.toISOString()}`}
									className={cn(
										// Above blocks so a meeting stays visible over Work; below plan ghosts (z-10).
										"pointer-events-none absolute z-[5] overflow-hidden rounded-sm bg-[repeating-linear-gradient(135deg,var(--night-600)_0_3px,var(--night-700)_3px_7px)] px-1.5 py-0.5 text-2xs leading-tight text-cream-400",
										short && "flex items-baseline gap-1 pt-px pb-0",
									)}
									style={{
										top: place.top,
										height: place.height - 2,
										...colStyle(cols.get(`busy-${s.start.toISOString()}`)),
									}}
								>
									<strong className="block truncate font-semibold">{s.title ?? "Busy"}</strong>{" "}
									<span className="block truncate">{short ? time(s.start) : `${time(s.start)}–${time(s.end)}`}</span>
								</div>
							);
						})}
						{inDay.map(({ b, place }) => {
							const type = types.get(b.blockTypeId);
							const minutes = differenceInMinutes(b.span.end, b.span.start);
							const size = minutes < 30 ? "bar" : minutes <= 45 ? "one" : minutes >= 90 ? "long" : "";
							// Visible text first (WCAG 2.5.3 Label in Name), then the day.
							const label = `${type?.name ?? "Block"} ${time(b.span.start)}–${time(b.span.end)}, ${format(b.span.start, "EEE d")}${b.doneAt ? `, done, ${b.kcal ?? 0} kcal` : ""}${warned.has(b.id) ? ", breaks a rule" : ""}${replaced.has(b.id) ? ", replaced by the plan" : ""}${isPending(b) ? ", saving" : ". Edit"}`;
							return (
								<button
									key={b.id}
									type="button"
									data-block-id={b.id}
									disabled={isPending(b)}
									aria-label={label}
									title={`${type?.name ?? "Block"} ${time(b.span.start)}–${time(b.span.end)}`}
									onClick={(e) => e.detail === 0 && onOpen(b, e.currentTarget)}
									className={cn(
										"group absolute cursor-grab overflow-hidden rounded-sm px-1.5 py-0.5 text-left text-2xs leading-tight active:cursor-grabbing",
										type ? kindStyle[type.kind].fill : "bg-night-600 text-cream-200",
										size === "bar" && "p-0",
										size === "one" && "flex items-baseline gap-1",
										isPending(b) && "cursor-progress opacity-70",
										b.doneAt && "cursor-pointer active:cursor-pointer",
										warned.has(b.id) && "ring-2 ring-amber ring-inset",
										replaced.has(b.id) &&
											"bg-[repeating-linear-gradient(135deg,var(--night-600)_0_2px,var(--night-800)_2px_6px)] text-cream-400 line-through",
										drag && drag.mode !== "create" && drag.id === b.id && "z-10 ring-2 ring-cream-100",
									)}
									style={{ top: place.top, height: place.height - 2, ...colStyle(cols.get(`b-${b.id}`)) }}
								>
									{size !== "bar" && (
										<>
											<strong className={cn("block font-semibold", size === "long" ? "break-words" : "truncate")}>
												{type?.name ?? "Block"}
												{b.doneAt ? (
													<Check className="ml-1 inline size-3 align-[-2px]" aria-hidden />
												) : (
													b.pinned && <Pin className="ml-1 inline size-2.5 align-[-1px]" aria-hidden />
												)}
											</strong>{" "}
											<span className={cn("block opacity-85", size === "long" ? "break-words" : "truncate")}>
												{size === "one" ? time(b.span.start) : `${time(b.span.start)}–${time(b.span.end)}`}
											</span>
										</>
									)}
									{!b.doneAt && (
										<span data-resize aria-hidden className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize" />
									)}
								</button>
							);
						})}
						{eventsIn.map(({ ev, start, end, place }) => {
							const short = differenceInMinutes(end, start) <= 45;
							return (
								<button
									key={ev.id}
									type="button"
									data-event-id={ev.id}
									disabled={isPending(ev)}
									aria-label={`${ev.title} ${time(start)}–${time(end)}, ${format(start, "EEE d")}, event. Edit`}
									title={`${ev.title} ${time(start)}–${time(end)}`}
									onClick={(e) => onOpenEvent(ev, e.currentTarget)}
									className={cn(
										// Over blocks and busy time: an event is the fixed point the week plans around.
										"absolute z-[6] cursor-pointer overflow-hidden rounded-sm border-l-[3px] border-cream-100 bg-night-800 px-1.5 py-0.5 text-left text-2xs leading-tight text-cream-100 outline-1 outline-cream-600 -outline-offset-1",
										short && "flex items-baseline gap-1 pt-px pb-0",
										isPending(ev) && "cursor-progress opacity-70",
									)}
									style={{ top: place.top, height: place.height - 2, ...colStyle(cols.get(`e-${ev.id}`)) }}
								>
									<strong className="block truncate font-semibold">
										{ev.title}
										{ev.remind && <Bell className="ml-1 inline size-2.5 align-[-1px]" aria-hidden />}
									</strong>{" "}
									<span className="block truncate opacity-85">
										{short ? time(start) : `${time(start)}–${time(end)}`}
									</span>
								</button>
							);
						})}
						{drag?.mode === "create" && drag.day === i && preview && placeType && (
							<CreatePreview span={preview} day={day} grid={grid} type={placeType} />
						)}
						{isSameDay(day, today) && (
							<div
								className="pointer-events-none absolute -inset-x-1 z-20 h-0.5 bg-amber before:absolute before:-top-[3px] before:-left-[3px] before:size-2 before:rounded-full before:bg-amber"
								style={{
									top: ((differenceInMinutes(today, startOfDay(today)) - grid.startHour * 60) / 60) * grid.hourPx,
								}}
								aria-hidden
							/>
						)}
					</section>
				);
			})}
		</div>
	);
}

function CreatePreview({ span, day, grid, type }: { span: Span; day: Date; grid: Grid; type: BlockType }) {
	const place = placeInDay(span.start, span.end, day, grid);
	if (!place) return null;
	return (
		<div
			className="pointer-events-none absolute right-0 left-[7px] rounded-sm bg-tide-soft px-1.5 py-0.5 text-2xs text-cream-100 outline-[1.5px] outline-tide outline-dashed -outline-offset-[1.5px]"
			style={{ top: place.top, height: place.height - 2 }}
		>
			<strong className="block truncate font-semibold">{type.name}</strong>
			{time(span.start)}–{time(span.end)}
		</div>
	);
}

/** Earlier first; on a tie the longer block first, so it sits underneath (Work under a walking pad starting with it). */
export const byStartThenLongest = (a: Span, b: Span) =>
	a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime();

/** Left gutter (px) kept clear for the fast strip. */
const FAST_GUTTER = 7;

/** Horizontal position of an item in its column, inside the space right of the fast gutter. */
const colStyle = (c: { col: number; cols: number } | undefined) => {
	const { col, cols } = c ?? { col: 0, cols: 1 };
	const gap = cols > 1 ? 2 : 0;
	return {
		left: `calc(${FAST_GUTTER}px + (100% - ${FAST_GUTTER}px) * ${col / cols})`,
		width: `calc((100% - ${FAST_GUTTER}px) / ${cols} - ${gap}px)`,
	};
};

/**
 * Side-by-side columns for items that overlap in time (blocks, busy time, events).
 * Each run of chained overlaps shares one column count; an item takes the first column free when it starts.
 */
export function columnLayout(items: { key: string; top: number; height: number }[]) {
	const out = new Map<string, { col: number; cols: number }>();
	const sorted = [...items].sort((a, b) => a.top - b.top || b.height - a.height);
	let group: { key: string; col: number }[] = [];
	let ends: number[] = [];
	let groupEnd = Number.NEGATIVE_INFINITY;
	const flush = () => {
		for (const g of group) out.set(g.key, { col: g.col, cols: ends.length });
		group = [];
		ends = [];
	};
	for (const it of sorted) {
		if (it.top >= groupEnd) flush();
		let col = ends.findIndex((e) => e <= it.top);
		if (col < 0) col = ends.length;
		ends[col] = it.top + it.height;
		group.push({ key: it.key, col });
		groupEnd = Math.max(groupEnd, it.top + it.height);
	}
	flush();
	return out;
}
