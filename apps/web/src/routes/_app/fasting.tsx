import { listFastsSuspenseQueryOptions, listRulesSuspenseQueryOptions } from "@mylife/api-client";
import { createFileRoute } from "@tanstack/react-router";
import { FastingPage } from "@/features/fasting/fasting-page";

export const Route = createFileRoute("/_app/fasting")({
	loader: ({ context: { queryClient } }) =>
		Promise.all([
			queryClient.ensureQueryData(listFastsSuspenseQueryOptions()),
			queryClient.ensureQueryData(listRulesSuspenseQueryOptions()),
		]),
	component: FastingPage,
});
