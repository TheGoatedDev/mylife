import { zodResolver } from "@hookform/resolvers/zod";
import {
	getCalendarFeedQueryKey,
	getCalendarFeedSuspenseQueryKey,
	useDeleteCalendarFeed,
	useGetCalendarFeedSuspense,
	useRefreshCalendarFeed,
	useReplaceCalendarFeed,
} from "@mylife/api-client";
import { type CalendarFeedInput, calendarFeedInputSchema } from "@mylife/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { problemMessage } from "@/lib/problem";
import { cn } from "@/lib/utils";
import { feedStatus } from "./feed-status";

export function CalendarFeedSection() {
	const { data: feed } = useGetCalendarFeedSuspense();
	const queryClient = useQueryClient();
	const refreshAll = () =>
		Promise.all([
			queryClient.invalidateQueries({ queryKey: getCalendarFeedSuspenseQueryKey() }),
			queryClient.invalidateQueries({ queryKey: getCalendarFeedQueryKey() }),
			queryClient.invalidateQueries({ queryKey: [{ url: "/v1/busy-events" }] }),
		]);
	const replace = useReplaceCalendarFeed();
	const refresh = useRefreshCalendarFeed();
	const remove = useDeleteCalendarFeed();
	const [editing, setEditing] = useState(!feed.configured);
	const [error, setError] = useState<string>();
	const form = useForm<CalendarFeedInput>({
		resolver: zodResolver(calendarFeedInputSchema),
		defaultValues: { url: "" },
	});
	const status = feedStatus(feed);

	const save = (body: CalendarFeedInput) =>
		replace
			.mutateAsync({ body })
			.then(refreshAll)
			.then(() => {
				setError(undefined);
				setEditing(false);
				form.reset();
				toast.success("Calendar connected");
			})
			.catch((e) => setError(problemMessage(e)));

	return (
		<section aria-labelledby="feed-heading" className="grid gap-5 rounded-lg bg-card p-5">
			<div>
				<h2 id="feed-heading" className="text-base font-semibold text-cream-100">
					Proton calendar
				</h2>
				<p className="mt-1 max-w-prose text-sm text-muted-foreground">
					MyLife reads when you're busy so it can plan around it. It only needs busy times, not event details.
				</p>
			</div>

			{feed.configured && (
				<div className="grid gap-3">
					<p className="flex items-center gap-2 text-sm">
						<span className={cn("size-2 rounded-full", status.tone === "ok" ? "bg-tide" : "bg-amber")} aria-hidden />
						<span className="text-cream-100">Connected</span>
						<span className="text-muted-foreground">
							· {feed.eventCount} busy times · {status.text}
						</span>
					</p>
					<p className="font-mono text-xs text-muted-foreground">{feed.urlHint}</p>
					{feed.lastStatus === "error" && feed.lastError && (
						<p role="alert" className="rounded-md bg-amber-soft px-3 py-2 text-sm text-cream-100">
							{feed.lastError}
						</p>
					)}
					<div className="flex flex-wrap gap-2">
						<Button
							variant="outline"
							disabled={refresh.isPending}
							onClick={() =>
								refresh
									.mutateAsync(undefined)
									.then(() => toast.success("Busy times updated"))
									.catch((e) => toast.error(problemMessage(e)))
									.finally(refreshAll)
							}
						>
							<RefreshCw className={cn(refresh.isPending && "animate-spin")} />
							{refresh.isPending ? "Fetching…" : "Refresh now"}
						</Button>
						{!editing && (
							<Button variant="ghost" onClick={() => setEditing(true)}>
								Change link
							</Button>
						)}
						<Button
							variant="ghost"
							className="text-muted-foreground"
							onClick={() =>
								remove
									.mutateAsync(undefined)
									.then(refreshAll)
									.then(() => {
										setEditing(true);
										toast.success("Calendar removed");
									})
							}
						>
							<Trash2 />
							Remove
						</Button>
					</div>
				</div>
			)}

			{editing && (
				<form onSubmit={form.handleSubmit(save)} noValidate className="grid max-w-xl gap-4">
					<ol className="grid list-decimal gap-1 pl-5 text-sm text-muted-foreground">
						<li>Open Proton Calendar on the web, then Settings → Calendars.</li>
						<li>Choose your calendar, then under “Share with anyone” select Create link.</li>
						<li>Pick “Limited view” (busy times only) and copy the link.</li>
					</ol>
					<Controller
						name="url"
						control={form.control}
						render={({ field, fieldState }) => (
							<Field data-invalid={fieldState.invalid}>
								<FieldLabel htmlFor="feed-url">Share link</FieldLabel>
								<Input
									{...field}
									id="feed-url"
									type="url"
									inputMode="url"
									autoComplete="off"
									spellCheck={false}
									placeholder="https://calendar.proton.me/api/calendar/v1/url/…"
									aria-invalid={fieldState.invalid}
								/>
								<FieldDescription>The link is stored on the server and never shown again in full.</FieldDescription>
								{fieldState.error && <FieldError errors={[fieldState.error]} />}
							</Field>
						)}
					/>
					{error && (
						<p role="alert" className="rounded-md bg-amber-soft px-3 py-2 text-sm text-cream-100">
							{error}
						</p>
					)}
					<div className="flex gap-2">
						<Button type="submit" disabled={form.formState.isSubmitting}>
							{form.formState.isSubmitting ? "Checking link…" : "Connect calendar"}
						</Button>
						{feed.configured && (
							<Button type="button" variant="ghost" onClick={() => setEditing(false)}>
								Cancel
							</Button>
						)}
					</div>
				</form>
			)}
		</section>
	);
}
