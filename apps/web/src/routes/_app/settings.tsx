import {
	getCalendarOutSuspenseQueryOptions,
	getPushConfigSuspenseQueryOptions,
	listCalendarFeedsSuspenseQueryOptions,
	listConnectedClientsSuspenseQueryOptions,
} from "@mylife/api-client";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarFeedSection } from "@/features/settings/calendar-feed-section";
import { CalendarOutSection } from "@/features/settings/calendar-out-section";
import { ConnectedAppsSection } from "@/features/settings/connected-apps-section";
import { RemindersSection } from "@/features/settings/reminders-section";

export const Route = createFileRoute("/_app/settings")({
	loader: ({ context }) =>
		Promise.all([
			context.queryClient.ensureQueryData(listCalendarFeedsSuspenseQueryOptions()),
			context.queryClient.ensureQueryData(getCalendarOutSuspenseQueryOptions()),
			context.queryClient.ensureQueryData(getPushConfigSuspenseQueryOptions()),
			context.queryClient.ensureQueryData(listConnectedClientsSuspenseQueryOptions()),
		]),
	component: () => (
		<div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6">
			<h1 className="mb-6 text-xl font-semibold tracking-tight text-cream-100">Settings</h1>
			<div className="grid gap-6">
				<CalendarFeedSection />
				<CalendarOutSection />
				<RemindersSection />
				<ConnectedAppsSection />
			</div>
		</div>
	),
});
