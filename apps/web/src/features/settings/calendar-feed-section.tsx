import { zodResolver } from "@hookform/resolvers/zod";
import {
	type CalendarFeed,
	useCreateCalendarFeed,
	useDeleteCalendarFeed,
	useListCalendarFeedsSuspense,
	useRefreshCalendarFeed,
	useUpdateCalendarFeed,
} from "@mylife/api-client";
import { calendarFeedInputSchema, MAX_CALENDAR_FEEDS } from "@mylife/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { problemMessage } from "@/lib/problem";
import { cn } from "@/lib/utils";
import { feedStatus, providerName } from "./feed-status";

const addSchema = calendarFeedInputSchema;
// Editing: a blank link keeps the current one.
const editSchema = calendarFeedInputSchema.extend({
	url: z.union([z.literal(""), calendarFeedInputSchema.shape.url]),
});
type FeedForm = z.infer<typeof editSchema>;

/** Invalidates everything a calendar change can move: the list, busy time, warnings and clashes. */
function useRefreshAll() {
	const queryClient = useQueryClient();
	return () =>
		Promise.all(
			["/v1/calendar-feeds", "/v1/busy-events", "/v1/rule-violations", "/v1/clashes"].map((url) =>
				queryClient.invalidateQueries({ queryKey: [{ url }] }),
			),
		);
}

export function CalendarFeedSection() {
	const { data } = useListCalendarFeedsSuspense();
	const feeds = data.data;
	const refreshAll = useRefreshAll();
	const create = useCreateCalendarFeed();
	const [adding, setAdding] = useState(false);
	const full = feeds.length >= MAX_CALENDAR_FEEDS;

	return (
		<section aria-labelledby="feed-heading" className="grid gap-5 rounded-lg bg-card p-5">
			<div>
				<h2 id="feed-heading" className="text-base font-semibold text-cream-100">
					Calendars
				</h2>
				<p className="mt-1 max-w-prose text-sm text-muted-foreground">
					MyLife² reads when you're busy in these calendars so it can plan around it. Any calendar with an iCal (.ics)
					link works. When a calendar shares event titles, MyLife² shows them.
				</p>
			</div>

			{feeds.length > 0 && (
				<ul aria-label="Connected calendars" className="grid gap-3">
					{feeds.map((f) => (
						<FeedItem key={f.id} feed={f} />
					))}
				</ul>
			)}

			{adding ? (
				<FeedFormView
					mode="add"
					onCancel={() => setAdding(false)}
					onSubmit={(body) =>
						create.mutateAsync({ body }).then(async () => {
							await refreshAll();
							setAdding(false);
							toast.success(`${body.name} connected`);
						})
					}
				/>
			) : full ? (
				<p className="text-sm text-muted-foreground">
					{MAX_CALENDAR_FEEDS} calendars is the most MyLife² reads. Remove one to add another.
				</p>
			) : (
				<div>
					<Button variant="outline" onClick={() => setAdding(true)}>
						<Plus />
						{feeds.length ? "Add another calendar" : "Add calendar"}
					</Button>
				</div>
			)}
		</section>
	);
}

function FeedItem({ feed }: { feed: CalendarFeed }) {
	const refreshAll = useRefreshAll();
	const refresh = useRefreshCalendarFeed();
	const update = useUpdateCalendarFeed();
	const remove = useDeleteCalendarFeed();
	const [editing, setEditing] = useState(false);
	const status = feedStatus(feed);
	const path = { id: feed.id };

	return (
		<li className="grid gap-3 rounded-md bg-night-850 p-4">
			<div className="grid gap-1">
				<p className="flex flex-wrap items-center gap-x-2 text-sm">
					<span className={cn("size-2 rounded-full", status.tone === "ok" ? "bg-tide" : "bg-amber")} aria-hidden />
					<span className="font-semibold text-cream-100">{feed.name}</span>
					<span className="text-muted-foreground">
						· {feed.eventCount} busy {feed.eventCount === 1 ? "time" : "times"} · {status.text}
					</span>
				</p>
				<p className="font-mono text-xs break-all text-muted-foreground">{feed.urlHint}</p>
			</div>
			{feed.lastStatus === "error" && feed.lastError && (
				<p role="alert" className="rounded-md bg-amber-soft px-3 py-2 text-sm text-cream-100">
					{feed.lastError}
				</p>
			)}
			{editing ? (
				<FeedFormView
					mode="edit"
					feed={feed}
					onCancel={() => setEditing(false)}
					onSubmit={({ name, url }) =>
						update.mutateAsync({ path, body: { name, ...(url && { url }) } }).then(async () => {
							await refreshAll();
							setEditing(false);
							toast.success(`${name} saved`);
						})
					}
				/>
			) : (
				<div className="flex flex-wrap gap-2">
					<Button
						variant="outline"
						disabled={refresh.isPending}
						aria-label={`Refresh ${feed.name}`}
						onClick={() =>
							refresh
								.mutateAsync({ path })
								.then(() => toast.success(`${feed.name} updated`))
								.catch((e) => toast.error(problemMessage(e)))
								.finally(refreshAll)
						}
					>
						<RefreshCw className={cn(refresh.isPending && "animate-spin")} />
						{refresh.isPending ? "Fetching…" : "Refresh"}
					</Button>
					<Button variant="ghost" aria-label={`Edit ${feed.name}`} onClick={() => setEditing(true)}>
						<Pencil />
						Edit
					</Button>
					<Button
						variant="ghost"
						className="text-muted-foreground"
						aria-label={`Remove ${feed.name}`}
						onClick={() =>
							remove
								.mutateAsync({ path })
								.then(refreshAll)
								.then(() => toast.success(`${feed.name} removed`))
								.catch((e) => toast.error(problemMessage(e)))
						}
					>
						<Trash2 />
						Remove
					</Button>
				</div>
			)}
		</li>
	);
}

function FeedFormView({
	mode,
	feed,
	onSubmit,
	onCancel,
}: {
	mode: "add" | "edit";
	feed?: CalendarFeed;
	onSubmit: (values: FeedForm) => Promise<void>;
	onCancel: () => void;
}) {
	const [error, setError] = useState<string>();
	const form = useForm<FeedForm>({
		resolver: zodResolver(mode === "add" ? addSchema : editSchema),
		defaultValues: { name: feed?.name ?? "", url: "" },
	});
	const id = (field: string) => `${mode}-${feed?.id ?? "new"}-${field}`;
	const submit = (values: FeedForm) => onSubmit(values).catch((e) => setError(problemMessage(e)));

	return (
		<form onSubmit={form.handleSubmit(submit)} noValidate className="grid max-w-xl gap-4">
			{mode === "add" && <ProviderHelp />}
			<Controller
				name="url"
				control={form.control}
				render={({ field, fieldState }) => (
					<Field data-invalid={fieldState.invalid}>
						<FieldLabel htmlFor={id("url")}>{mode === "add" ? "iCal link" : "New iCal link"}</FieldLabel>
						<Input
							{...field}
							id={id("url")}
							type="url"
							inputMode="url"
							autoComplete="off"
							spellCheck={false}
							placeholder="https://…"
							aria-invalid={fieldState.invalid}
							onChange={(e) => {
								field.onChange(e);
								// Suggest a name from the link until the owner types their own.
								if (mode === "add" && !form.formState.dirtyFields.name)
									form.setValue("name", providerName(e.target.value));
							}}
						/>
						<FieldDescription>
							{mode === "add"
								? "The link is stored on the server and never shown again in full."
								: "Leave blank to keep the current link."}
						</FieldDescription>
						{fieldState.error && <FieldError errors={[fieldState.error]} />}
					</Field>
				)}
			/>
			<Controller
				name="name"
				control={form.control}
				render={({ field, fieldState }) => (
					<Field data-invalid={fieldState.invalid}>
						<FieldLabel htmlFor={id("name")}>Name</FieldLabel>
						<Input
							{...field}
							id={id("name")}
							maxLength={40}
							placeholder="Work"
							aria-invalid={fieldState.invalid}
							onChange={(e) => form.setValue("name", e.target.value, { shouldDirty: true })}
						/>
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
					{form.formState.isSubmitting ? "Checking link…" : mode === "add" ? "Connect calendar" : "Save"}
				</Button>
				<Button type="button" variant="ghost" onClick={onCancel}>
					Cancel
				</Button>
			</div>
		</form>
	);
}

const PROVIDERS: [string, string[]][] = [
	[
		"Proton",
		[
			"Proton Calendar on the web: Settings → Calendars.",
			"Choose the calendar, then under “Share with anyone” select Create link.",
			"Pick “Limited view” (busy times only) or “Full view” (with titles) and copy the link.",
		],
	],
	[
		"Google",
		[
			"Google Calendar on the web: Settings → your calendar under “Settings for my calendars”.",
			"Under “Integrate calendar”, copy “Secret address in iCal format”.",
		],
	],
	[
		"Outlook",
		[
			"Outlook on the web: Settings → Calendar → Shared calendars.",
			"Under “Publish a calendar”, pick the calendar and “Can view when I'm busy” or “Can view titles and locations”.",
			"Publish, then copy the ICS link.",
		],
	],
	[
		"iCloud",
		[
			"Calendar on iCloud.com: next to the calendar, choose share.",
			"Turn on “Public Calendar” and copy the link (it starts with webcal://; change that to https://).",
		],
	],
];

function ProviderHelp() {
	return (
		<details className="rounded-md bg-night-850 px-3 py-2 text-sm text-muted-foreground">
			<summary className="cursor-pointer text-cream-200">Where do I find the link?</summary>
			<div className="mt-2 grid gap-3">
				{PROVIDERS.map(([name, steps]) => (
					<div key={name}>
						<p className="font-semibold text-cream-200">{name}</p>
						<ol className="grid list-decimal gap-0.5 pl-5">
							{steps.map((s) => (
								<li key={s}>{s}</li>
							))}
						</ol>
					</div>
				))}
				<p>Other calendars work too: look for a private or public iCal (.ics) link.</p>
			</div>
		</details>
	);
}
