import { listBlockTypesSuspenseQueryOptions } from "@mylife/api-client";
import { createFileRoute } from "@tanstack/react-router";
import { BlockTypesPage } from "@/features/block-types/block-types-page";

export const Route = createFileRoute("/_app/block-types")({
	loader: ({ context }) => context.queryClient.ensureQueryData(listBlockTypesSuspenseQueryOptions()),
	component: BlockTypesPage,
});
