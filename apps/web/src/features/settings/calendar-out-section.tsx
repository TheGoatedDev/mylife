import {
	getCalendarOutSuspenseQueryKey,
	useCreateCalendarOutLink,
	useDeleteCalendarOut,
	useGetCalendarOutSuspense,
} from "@mylife/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Copy, Link2, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { problemMessage } from "@/lib/problem";

export function CalendarOutSection() {
	const { data: status } = useGetCalendarOutSuspense();
	const queryClient = useQueryClient();
	const refresh = () => queryClient.invalidateQueries({ queryKey: getCalendarOutSuspenseQueryKey() });
	const create = useCreateCalendarOutLink();
	const remove = useDeleteCalendarOut();
	// Only a hash is stored, so the full link exists here only until the page is left.
	const [url, setUrl] = useState<string>();

	const makeLink = () =>
		create
			.mutateAsync(undefined)
			.then((r) => {
				setUrl(r.url);
				return refresh();
			})
			.catch((e) => toast.error(problemMessage(e)));

	return (
		<section aria-labelledby="out-heading" className="grid gap-5 rounded-lg bg-card p-5">
			<div>
				<h2 id="out-heading" className="text-base font-semibold text-cream-100">
					Show my plan in your calendar app
				</h2>
				<p className="mt-1 max-w-prose text-sm text-muted-foreground">
					A private link to your blocks that Proton, Google, Outlook or Apple Calendar can subscribe to. They refresh it
					every few hours, so use MyLife² for the live view.
				</p>
			</div>

			{url && (
				<div className="grid max-w-xl gap-3">
					<Field>
						<FieldLabel htmlFor="out-url">Feed link</FieldLabel>
						<div className="flex gap-2">
							<Input
								id="out-url"
								readOnly
								value={url}
								className="font-mono text-xs"
								onFocus={(e) => e.currentTarget.select()}
							/>
							<Button
								variant="outline"
								onClick={() =>
									navigator.clipboard
										.writeText(url)
										.then(() => toast.success("Link copied"))
										.catch(() => toast.error("Couldn't copy. Select the link and copy it."))
								}
							>
								<Copy />
								Copy
							</Button>
						</div>
						<FieldDescription>
							Shown once. Anyone with it can see your blocks. Add it in your calendar app as a calendar from URL
							(subscribe).
						</FieldDescription>
					</Field>
				</div>
			)}

			{status.enabled && !url && status.createdAt && (
				<p className="text-sm text-muted-foreground">
					Link made {format(new Date(status.createdAt), "d MMMM yyyy, HH:mm")}. It's only shown once; make a new link to
					see one again.
				</p>
			)}

			<div className="flex flex-wrap gap-2">
				<Button onClick={makeLink} disabled={create.isPending}>
					<Link2 />
					{status.enabled ? "Make a new link" : "Make a feed link"}
				</Button>
				{status.enabled && (
					<Button
						variant="ghost"
						className="text-muted-foreground"
						onClick={() =>
							remove
								.mutateAsync(undefined)
								.then(() => {
									setUrl(undefined);
									toast.success("Feed link turned off");
									return refresh();
								})
								.catch((e) => toast.error(problemMessage(e)))
						}
					>
						<Trash2 />
						Turn off
					</Button>
				)}
			</div>
			{status.enabled && (
				<p className="text-xs text-muted-foreground">
					A new link stops the old one working. Update it in your calendar app after.
				</p>
			)}
		</section>
	);
}
