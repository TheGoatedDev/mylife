import { authClient } from "@mylife/auth/client";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Moon } from "@/features/week/moon";

const SCOPES = {
	"mylife:read": { label: "See your week", detail: "Blocks, busy time, rules, block types and settings." },
	"mylife:write": {
		label: "Change your calendar",
		detail: "Place, move and delete blocks, accept plans, and edit rules, block types and calendar links.",
	},
} as const;
type Scope = keyof typeof SCOPES;

export const Route = createFileRoute("/oauth/consent")({
	// Loose: Better Auth signs the whole query; it goes back unchanged with the answer.
	validateSearch: z.looseObject({ client_id: z.string(), scope: z.string().default("") }),
	beforeLoad: async ({ location }) => {
		const { data } = await authClient.getSession();
		if (!data) throw redirect({ to: "/login", search: { redirect: location.href } });
	},
	loaderDeps: ({ search }) => ({ clientId: search.client_id }),
	loader: async ({ deps }) => {
		const { data } = await authClient.$fetch<{ client_name?: string; client_uri?: string }>("/oauth2/public-client", {
			query: { client_id: deps.clientId },
		});
		return { name: data?.client_name ?? "An app", uri: data?.client_uri };
	},
	component: ConsentPage,
});

function ConsentPage() {
	const { scope } = Route.useSearch();
	const client = Route.useLoaderData();
	const requested = scope.split(" ");
	const asked = (Object.keys(SCOPES) as Scope[]).filter((s) => requested.includes(s));
	const [granted, setGranted] = useState<Set<Scope>>(new Set(asked));
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();

	async function answer(accept: boolean) {
		setBusy(true);
		setError(undefined);
		// OAuth plumbing scopes (openid, offline_access) go with any grant; only MyLife's are the user's choice.
		const keep = requested.filter((s) => !(s in SCOPES) || granted.has(s as Scope));
		const { data, error } = await authClient.$fetch<{ url: string }>("/oauth2/consent", {
			method: "POST",
			body: accept ? { accept, scope: keep.join(" ") } : { accept },
		});
		if (data?.url) return window.location.assign(data.url);
		setBusy(false);
		setError(error?.message ?? "Something went wrong. Start again from the app.");
	}

	return (
		<main className="grid min-h-dvh place-items-center px-4">
			<div className="w-full max-w-md">
				<div className="mb-8 flex items-center gap-3">
					<Moon fraction={0.7} size={28} />
					<span className="text-xl font-semibold text-cream-100">MyLife²</span>
				</div>
				<h1 className="text-lg font-semibold text-cream-100">Connect {client.name}?</h1>
				<p className="mt-1 text-sm text-muted-foreground">
					{client.uri ? `${new URL(client.uri).host} wants` : "It wants"} access to your MyLife² account. You can
					disconnect it any time in Settings.
				</p>
				<fieldset className="mt-6 grid gap-4 rounded-lg bg-card p-4">
					<legend className="sr-only">Access</legend>
					{asked.map((s) => (
						<label key={s} htmlFor={`scope-${s}`} className="flex items-start gap-3">
							<Switch
								id={`scope-${s}`}
								className="mt-0.5 shrink-0"
								checked={granted.has(s)}
								onCheckedChange={(on) =>
									setGranted((g) => {
										const next = new Set(g);
										if (on) next.add(s);
										else next.delete(s);
										return next;
									})
								}
							/>
							<span>
								<span className="block text-sm font-medium text-cream-100">{SCOPES[s].label}</span>
								<span className="block text-sm text-muted-foreground">{SCOPES[s].detail}</span>
							</span>
						</label>
					))}
				</fieldset>
				{error && (
					<p role="alert" className="mt-4 rounded-md bg-amber-soft px-3 py-2 text-sm text-cream-100">
						{error}
					</p>
				)}
				<div className="mt-6 flex gap-2">
					<Button size="lg" disabled={busy || granted.size === 0} onClick={() => answer(true)}>
						Allow
					</Button>
					<Button size="lg" variant="ghost" disabled={busy} onClick={() => answer(false)}>
						Deny
					</Button>
				</div>
			</div>
		</main>
	);
}
