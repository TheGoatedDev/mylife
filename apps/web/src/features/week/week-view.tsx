import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { addDays, format, formatISO, getISOWeek, isSameDay } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Moon } from "./moon";
import { settingsQuery } from "./settings-query";
import { awakeLength, gridRange, weekDays, weekdayKeys, weekTitle } from "./week-math";

const iso = (d: Date) => formatISO(d, { representation: "date" });
const hours = (n: number) =>
	Number.isInteger(n) ? `${n}` : `${Math.floor(n)}:${String(Math.round((n % 1) * 60)).padStart(2, "0")}`;

export function WeekView({ weekParam, today = new Date() }: { weekParam?: string; today?: Date }) {
	const { data: settings } = useSuspenseQuery(settingsQuery);
	const days = weekDays(weekParam, today);
	const first = days[0] as Date;
	const last = days[6] as Date;
	const { start, end } = gridRange(settings.awakeHours);
	const rows = end - start;

	return (
		<div className="flex min-w-0 flex-1 flex-col px-6 pt-6 pb-8">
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

			<section aria-label="Today" className="grid gap-3 md:hidden">
				<div className="flex items-center gap-3">
					<Moon fraction={0} size={32} />
					<div>
						<p className="text-lg font-semibold text-cream-100">{format(today, "EEE d MMMM")}</p>
						<p className="text-xs text-muted-foreground">
							0 h planned of{" "}
							{hours(
								awakeLength(settings.awakeHours[weekdayKeys[(today.getDay() + 6) % 7] as (typeof weekdayKeys)[number]]),
							)}{" "}
							h
						</p>
					</div>
				</div>
				<p className="rounded-lg bg-night-900 px-4 py-6 text-sm text-muted-foreground">Nothing planned today.</p>
			</section>

			<div className="hidden grid-cols-[44px_repeat(7,minmax(0,1fr))] gap-x-1.5 md:grid">
				<div />
				{days.map((d, i) => {
					const awake = awakeLength(settings.awakeHours[weekdayKeys[i] as (typeof weekdayKeys)[number]]);
					const today_ = isSameDay(d, today);
					return (
						<div
							key={iso(d)}
							className={cn("flex h-13 items-center gap-2 font-semibold text-cream-400", today_ && "text-tide")}
						>
							<Moon fraction={0} label={`Nothing planned of ${hours(awake)} hours awake`} />
							<div>
								{format(d, "EEE d")}
								<small className={cn("block text-2xs font-normal text-muted-foreground", today_ && "text-cream-400")}>
									0 / {hours(awake)} h
								</small>
							</div>
						</div>
					);
				})}

				<div className="relative" style={{ height: `calc(var(--hour) * ${rows})` }}>
					{Array.from({ length: rows }, (_, i) => start + i).map((hour) => (
						<span
							key={hour}
							className="absolute right-1.5 -translate-y-[7px] text-2xs text-cream-600"
							style={{ top: `calc(var(--hour) * ${hour - start})` }}
						>
							{String(hour).padStart(2, "0")}:00
						</span>
					))}
				</div>
				{days.map((d) => (
					<section
						key={iso(d)}
						aria-label={format(d, "EEEE d MMMM")}
						className="relative bg-[repeating-linear-gradient(to_bottom,var(--night-700)_0_1px,transparent_1px_var(--hour))]"
						style={{ height: `calc(var(--hour) * ${rows})` }}
					/>
				))}
			</div>
			<p className="mt-6 hidden text-sm text-muted-foreground md:block">Nothing planned this week yet.</p>
		</div>
	);
}
