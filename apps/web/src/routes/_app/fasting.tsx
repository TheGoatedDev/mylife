import { listFastsSuspenseQueryOptions } from "@mylife/api-client";
import { createFileRoute } from "@tanstack/react-router";
import { FastingPage } from "@/features/fasting/fasting-page";

export const Route = createFileRoute("/_app/fasting")({
	loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(listFastsSuspenseQueryOptions()),
	component: FastingPage,
});
