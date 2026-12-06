import {
	getSettingsSuspenseQueryOptions,
	listBlockTypesSuspenseQueryOptions,
	listFastsSuspenseQueryOptions,
} from "@mylife/api-client";
import { createFileRoute } from "@tanstack/react-router";
import {
	weekBlocksQuery,
	weekBusyQuery,
	weekClashesQuery,
	weekRange,
	weekViolationsQuery,
} from "@/features/week/use-week-blocks";
import { weekEventsQuery } from "@/features/week/use-week-events";
import { weekDays } from "@/features/week/week-math";
import { weekSearchSchema } from "@/features/week/week-search";
import { WeekView } from "@/features/week/week-view";

export const Route = createFileRoute("/_app/")({
	validateSearch: weekSearchSchema,
	loaderDeps: ({ search }) => ({ week: search.week }),
	loader: ({ context, deps }) =>
		Promise.all([
			context.queryClient.ensureQueryData(getSettingsSuspenseQueryOptions()),
			context.queryClient.ensureQueryData(listBlockTypesSuspenseQueryOptions()),
			context.queryClient.ensureQueryData(weekBlocksQuery(weekDays(deps.week, new Date())[0] as Date)),
			context.queryClient.ensureQueryData(weekBusyQuery(weekDays(deps.week, new Date())[0] as Date)),
			context.queryClient.ensureQueryData(weekEventsQuery(weekDays(deps.week, new Date())[0] as Date)),
			context.queryClient.ensureQueryData(weekViolationsQuery(weekDays(deps.week, new Date())[0] as Date)),
			context.queryClient.ensureQueryData(weekClashesQuery(weekDays(deps.week, new Date())[0] as Date)),
			context.queryClient.ensureQueryData(
				listFastsSuspenseQueryOptions({ query: weekRange(weekDays(deps.week, new Date())[0] as Date) }),
			),
			context.queryClient.ensureQueryData(listFastsSuspenseQueryOptions()),
		]),
	component: WeekPage,
});

function WeekPage() {
	const { week } = Route.useSearch();
	return <WeekView weekParam={week} />;
}
