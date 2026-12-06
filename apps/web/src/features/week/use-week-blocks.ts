import {
	type Block,
	type BlockList,
	listBlocksSuspenseQueryOptions,
	listBusyEventsSuspenseQueryOptions,
	listClashesSuspenseQueryOptions,
	listRuleViolationsSuspenseQueryOptions,
	useCreateBlock,
	useDeleteBlock,
	useListBlocksSuspense,
	useMarkBlockDone,
	useUnmarkBlockDone,
	useUpdateBlock,
} from "@mylife/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { addDays, startOfDay } from "date-fns";
import { toast } from "sonner";
import { problemMessage } from "@/lib/problem";

export const weekRange = (monday: Date) => {
	const from = startOfDay(monday);
	return { from: from.toISOString(), to: addDays(from, 7).toISOString() };
};
export const weekBlocksQuery = (monday: Date) => listBlocksSuspenseQueryOptions({ query: weekRange(monday) });
export const weekBusyQuery = (monday: Date) => listBusyEventsSuspenseQueryOptions({ query: weekRange(monday) });
export const weekViolationsQuery = (monday: Date) =>
	listRuleViolationsSuspenseQueryOptions({ query: weekRange(monday) });
export const weekClashesQuery = (monday: Date) => listClashesSuspenseQueryOptions({ query: weekRange(monday) });

export type Span = { start: Date; end: Date };

/** The week's blocks plus create/move/delete with optimistic updates (rolled back on error). */
export function useWeekBlocks(monday: Date) {
	const queryClient = useQueryClient();
	const { queryKey } = weekBlocksQuery(monday);
	const { data } = useListBlocksSuspense({ query: weekRange(monday) });

	const optimistic = (change: (blocks: Block[]) => Block[]) => {
		const previous = queryClient.getQueryData<BlockList>(queryKey);
		queryClient.setQueryData<BlockList>(queryKey, (old) => old && { ...old, data: change(old.data) });
		return () => queryClient.setQueryData(queryKey, previous);
	};
	// Rules can add companions and change warnings and clashes, so refetch them all after any change.
	const settle = {
		onSettled: () =>
			Promise.all([
				queryClient.invalidateQueries({ queryKey }),
				queryClient.invalidateQueries({ queryKey: [{ url: "/v1/rule-violations" }] }),
				queryClient.invalidateQueries({ queryKey: [{ url: "/v1/clashes" }] }),
			]),
	};
	const fail = (rollback: () => void) => (err: unknown) => {
		rollback();
		toast.error(problemMessage(err, "Couldn't save the block."));
	};

	const create = useCreateBlock({ mutation: settle });
	const update = useUpdateBlock({ mutation: settle });
	const remove = useDeleteBlock({ mutation: settle });
	// Done changes the kcal balance too.
	const settleDone = {
		onSettled: () =>
			Promise.all([settle.onSettled(), queryClient.invalidateQueries({ queryKey: [{ url: "/v1/rewards/balance" }] })]),
	};
	const done = useMarkBlockDone({ mutation: settleDone });
	const undone = useUnmarkBlockDone({ mutation: settleDone });

	return {
		blocks: data.data,
		create(blockTypeId: string, span: Span) {
			const body = { blockTypeId, startsAt: span.start.toISOString(), endsAt: span.end.toISOString() };
			const temp: Block = {
				id: `tmp-${crypto.randomUUID()}`,
				pinned: true,
				source: "manual",
				doneAt: null,
				kcal: null,
				...body,
			};
			const rollback = optimistic((bs) => [...bs, temp]);
			return create.mutateAsync({ body }).catch(fail(rollback));
		},
		update(id: string, patch: Partial<Pick<Block, "blockTypeId" | "startsAt" | "endsAt">>) {
			const rollback = optimistic((bs) => bs.map((b) => (b.id === id ? { ...b, ...patch } : b)));
			return update.mutateAsync({ path: { id }, body: patch }).catch(fail(rollback));
		},
		markDone(id: string, kcal: number) {
			const rollback = optimistic((bs) =>
				bs.map((b) => (b.id === id ? { ...b, kcal, pinned: true, doneAt: new Date().toISOString() } : b)),
			);
			return done.mutateAsync({ path: { id }, body: { kcal } }).catch(fail(rollback));
		},
		unmarkDone(id: string) {
			const rollback = optimistic((bs) => bs.map((b) => (b.id === id ? { ...b, kcal: null, doneAt: null } : b)));
			return undone.mutateAsync({ path: { id } }).catch(fail(rollback));
		},
		remove(id: string) {
			const rollback = optimistic((bs) => bs.filter((b) => b.id !== id));
			return remove.mutateAsync({ path: { id } }).catch(fail(rollback));
		},
	};
}
