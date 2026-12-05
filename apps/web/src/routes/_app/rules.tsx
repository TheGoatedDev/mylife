import { listBlockTypesSuspenseQueryOptions, listRulesSuspenseQueryOptions } from "@mylife/api-client";
import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/features/rules/rules-page";

export const Route = createFileRoute("/_app/rules")({
	loader: ({ context }) =>
		Promise.all([
			context.queryClient.ensureQueryData(listRulesSuspenseQueryOptions()),
			context.queryClient.ensureQueryData(listBlockTypesSuspenseQueryOptions()),
		]),
	component: RulesPage,
});
