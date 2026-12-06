import {
	getKcalBalanceSuspenseQueryOptions,
	getRewardSettingsSuspenseQueryOptions,
	listRedemptionsSuspenseQueryOptions,
	listRewardsSuspenseQueryOptions,
} from "@mylife/api-client";
import { createFileRoute } from "@tanstack/react-router";
import { RewardsPage } from "@/features/rewards/rewards-page";

export const Route = createFileRoute("/_app/rewards")({
	loader: ({ context: { queryClient } }) =>
		Promise.all([
			queryClient.ensureQueryData(getKcalBalanceSuspenseQueryOptions()),
			queryClient.ensureQueryData(listRewardsSuspenseQueryOptions()),
			queryClient.ensureQueryData(listRedemptionsSuspenseQueryOptions()),
			queryClient.ensureQueryData(getRewardSettingsSuspenseQueryOptions()),
		]),
	component: RewardsPage,
});
