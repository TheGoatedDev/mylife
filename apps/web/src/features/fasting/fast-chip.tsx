import { useListFastsSuspense } from "@mylife/api-client";
import { Link } from "@tanstack/react-router";
import { Hourglass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { elapsedMin, hoursText, runningOf, useNow } from "./fast-math";
import { useEndFast } from "./fasting-page";

/** Shown on the week view while a fast runs: elapsed vs goal, and a way to end it. */
export function FastChip({ className }: { className?: string }) {
	const now = useNow();
	const { data } = useListFastsSuspense();
	const end = useEndFast();
	const fast = runningOf(data.data, now);
	if (!fast) return null;
	return (
		<div
			role="status"
			className={cn("flex items-center gap-1 rounded-full bg-tide-soft py-0.5 pr-0.5 pl-3 text-sm", className)}
		>
			<Link to="/fasting" className="flex items-center gap-1.5 text-cream-100 hover:underline">
				<Hourglass className="size-3.5 text-tide" aria-hidden />
				Fasting <span className="tabular-nums">{hoursText(elapsedMin(fast, now))}</span>{" "}
				<span className="text-muted-foreground">/ {hoursText(fast.goalMin)}</span>
			</Link>
			<Button size="sm" variant="ghost" className="rounded-full" onClick={() => end(fast)}>
				{fast.source === "solver" ? "Broke fast" : "End fast"}
			</Button>
		</div>
	);
}
