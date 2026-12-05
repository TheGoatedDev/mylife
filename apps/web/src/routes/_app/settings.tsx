import { getCalendarFeedSuspenseQueryOptions } from "@mylife/api-client";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarFeedSection } from "@/features/settings/calendar-feed-section";

export const Route = createFileRoute("/_app/settings")({
	loader: ({ context }) => context.queryClient.ensureQueryData(getCalendarFeedSuspenseQueryOptions()),
	component: () => (
		<div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6">
			<h1 className="mb-6 text-xl font-semibold tracking-tight text-cream-100">Settings</h1>
			<CalendarFeedSection />
		</div>
	),
});
