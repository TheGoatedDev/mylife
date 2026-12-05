import {
	listRulesSuspenseQueryKey,
	type Rule,
	useCreateRule,
	useDeleteRule,
	useListBlockTypesSuspense,
	useListRulesSuspense,
} from "@mylife/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { problemMessage } from "@/lib/problem";
import { RuleForm } from "./rule-form";
import { ruleText } from "./rule-text";

export function RulesPage() {
	const { data: rules } = useListRulesSuspense();
	const { data: types } = useListBlockTypesSuspense();
	const queryClient = useQueryClient();
	const refresh = () =>
		Promise.all([
			queryClient.invalidateQueries({ queryKey: listRulesSuspenseQueryKey() }),
			queryClient.invalidateQueries({ queryKey: [{ url: "/v1/rule-violations" }] }),
		]);
	const names = new Map(types.data.map((t) => [t.id, t.name]));
	const name = (id: string) => names.get(id) ?? "Unknown type";
	const [adding, setAdding] = useState(rules.data.length === 0);
	const [error, setError] = useState<string>();
	const create = useCreateRule();
	const remove = useDeleteRule();

	if (types.data.length === 0)
		return (
			<Page>
				<p className="rounded-lg bg-card px-5 py-8 text-sm text-muted-foreground">
					Rules connect block types.{" "}
					<Link to="/block-types" className="font-semibold text-tide underline-offset-4 hover:underline">
						Make a block type
					</Link>{" "}
					first.
				</p>
			</Page>
		);

	return (
		<Page
			action={
				!adding && (
					<Button onClick={() => setAdding(true)}>
						<Plus />
						New rule
					</Button>
				)
			}
		>
			{adding && (
				<section aria-label="New rule" className="mb-6 rounded-lg bg-card p-5">
					<RuleForm
						types={types.data}
						serverError={error}
						onCancel={rules.data.length ? () => setAdding(false) : undefined}
						onSubmit={(body) =>
							create
								.mutateAsync({ body })
								.then(refresh)
								.then(() => {
									setAdding(false);
									setError(undefined);
								})
								.catch((e) => setError(problemMessage(e)))
						}
					/>
				</section>
			)}
			<ul className="grid gap-2">
				{rules.data.map((r: Rule) => (
					<li key={r.id} className="flex items-center gap-3 rounded-lg bg-card px-4 py-3">
						<p className="mr-auto text-cream-100">{ruleText(r.params, name)}</p>
						<Button
							variant="ghost"
							size="icon-lg"
							aria-label={`Delete rule: ${ruleText(r.params, name)}`}
							onClick={() =>
								remove
									.mutateAsync({ path: { id: r.id } })
									.then(refresh)
									.catch((e) => toast.error(problemMessage(e)))
							}
						>
							<Trash2 />
						</Button>
					</li>
				))}
			</ul>
		</Page>
	);
}

function Page({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
	return (
		<div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6">
			<header className="mb-6 flex items-center gap-3">
				<h1 className="mr-auto text-xl font-semibold tracking-tight text-cream-100">Rules</h1>
				{action}
			</header>
			{children}
		</div>
	);
}
