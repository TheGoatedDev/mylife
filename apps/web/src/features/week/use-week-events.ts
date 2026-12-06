import {
	type Event,
	type EventList,
	listEventsSuspenseQueryOptions,
	useCreateEvent,
	useDeleteEvent,
	useListEventsSuspense,
	useUpdateEvent,
} from "@mylife/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { problemMessage } from "@/lib/problem";
import { type Span, weekRange } from "./use-week-blocks";

export const weekEventsQuery = (monday: Date) => listEventsSuspenseQueryOptions({ query: weekRange(monday) });

/** The week's one-off events plus create/edit/delete with optimistic updates (rolled back on error). */
export function useWeekEvents(monday: Date) {
	const queryClient = useQueryClient();
	const { queryKey } = weekEventsQuery(monday);
	const { data } = useListEventsSuspense({ query: weekRange(monday) });

	const optimistic = (change: (events: Event[]) => Event[]) => {
		const previous = queryClient.getQueryData<EventList>(queryKey);
		queryClient.setQueryData<EventList>(queryKey, (old) => old && { ...old, data: change(old.data) });
		return () => queryClient.setQueryData(queryKey, previous);
	};
	// Events are busy time: rule warnings and clashes can change with them.
	const settle = {
		onSettled: () =>
			Promise.all(
				["/v1/events", "/v1/rule-violations", "/v1/clashes"].map((url) =>
					queryClient.invalidateQueries({ queryKey: [{ url }] }),
				),
			),
	};
	const fail = (rollback: () => void) => (err: unknown) => {
		rollback();
		toast.error(problemMessage(err, "Couldn't save the event."));
	};

	const create = useCreateEvent({ mutation: settle });
	const update = useUpdateEvent({ mutation: settle });
	const remove = useDeleteEvent({ mutation: settle });

	return {
		events: data.data,
		create(title: string, span: Span, remind = true) {
			const body = { title, remind, startsAt: span.start.toISOString(), endsAt: span.end.toISOString() };
			const rollback = optimistic((es) => [...es, { id: `tmp-${crypto.randomUUID()}`, ...body }]);
			return create.mutateAsync({ body }).catch(fail(rollback));
		},
		update(id: string, patch: Partial<Omit<Event, "id">>) {
			const rollback = optimistic((es) => es.map((e) => (e.id === id ? { ...e, ...patch } : e)));
			return update.mutateAsync({ path: { id }, body: patch }).catch(fail(rollback));
		},
		remove(id: string) {
			const rollback = optimistic((es) => es.filter((e) => e.id !== id));
			return remove.mutateAsync({ path: { id } }).catch(fail(rollback));
		},
	};
}
