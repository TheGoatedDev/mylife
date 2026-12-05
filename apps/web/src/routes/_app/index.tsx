import { createFileRoute } from "@tanstack/react-router";
import { settingsQuery } from "@/features/week/settings-query";
import { weekSearchSchema } from "@/features/week/week-search";
import { WeekView } from "@/features/week/week-view";

export const Route = createFileRoute("/_app/")({
	validateSearch: weekSearchSchema,
	loader: ({ context }) => context.queryClient.ensureQueryData(settingsQuery),
	component: WeekPage,
});

function WeekPage() {
	const { week } = Route.useSearch();
	return <WeekView weekParam={week} />;
}
