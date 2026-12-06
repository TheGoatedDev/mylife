import {
	listConnectedClientsSuspenseQueryKey,
	useListConnectedClientsSuspense,
	useRevokeConnectedClient,
} from "@mylife/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Unplug } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { problemMessage } from "@/lib/problem";

const SCOPE_LABEL: Record<string, string> = { "mylife:read": "See your week", "mylife:write": "Change your calendar" };

export function ConnectedAppsSection() {
	const { data } = useListConnectedClientsSuspense();
	const queryClient = useQueryClient();
	const revoke = useRevokeConnectedClient();
	const mcpUrl = `${window.location.origin}/mcp`;

	return (
		<section aria-labelledby="apps-heading" className="grid gap-5 rounded-lg bg-card p-5">
			<div>
				<h2 id="apps-heading" className="text-base font-semibold text-cream-100">
					Connected apps
				</h2>
				<p className="mt-1 max-w-prose text-sm text-muted-foreground">
					AI apps such as Claude can read and plan your week through MyLife²'s MCP server. Add{" "}
					<code className="rounded bg-muted px-1 font-mono text-xs text-cream-100">{mcpUrl}</code> as a connector, then
					sign in and choose what it may do.
				</p>
			</div>
			{data.data.length === 0 ? (
				<p className="text-sm text-muted-foreground">No apps connected.</p>
			) : (
				<ul className="grid gap-3">
					{data.data.map((app) => (
						<li key={app.clientId} className="flex flex-wrap items-center justify-between gap-3">
							<div>
								<p className="text-sm font-medium text-cream-100">{app.name}</p>
								<p className="text-xs text-muted-foreground">
									{app.scopes.map((s) => SCOPE_LABEL[s] ?? s).join(" · ")}
									{app.lastTokenAt &&
										` · signed in ${formatDistanceToNow(new Date(app.lastTokenAt), { addSuffix: true })}`}
								</p>
							</div>
							<Button
								variant="ghost"
								className="text-muted-foreground"
								aria-label={`Disconnect ${app.name}`}
								disabled={revoke.isPending}
								onClick={() =>
									revoke
										.mutateAsync({ path: { clientId: app.clientId } })
										.then(() => {
											toast.success(`${app.name} disconnected`);
											return queryClient.invalidateQueries({ queryKey: listConnectedClientsSuspenseQueryKey() });
										})
										.catch((e) => toast.error(problemMessage(e)))
								}
							>
								<Unplug />
								Disconnect
							</Button>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
