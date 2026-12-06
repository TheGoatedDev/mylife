import {
	type BlockType,
	listBlockTypesQueryKey,
	useCreateBlockType,
	useDeleteBlockType,
	useListBlockTypesSuspense,
	useUpdateBlockType,
} from "@mylife/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { problemMessage } from "@/lib/problem";
import { cn } from "@/lib/utils";
import { BlockTypeForm } from "./block-type-form";
import { formatMinutes, kindStyle } from "./kind";

export function BlockTypesPage() {
	const { data } = useListBlockTypesSuspense();
	const queryClient = useQueryClient();
	const refresh = () => queryClient.invalidateQueries({ queryKey: listBlockTypesQueryKey() });
	const [editing, setEditing] = useState<string | "new" | null>(data.data.length ? null : "new");
	const [error, setError] = useState<string>();

	const create = useCreateBlockType();
	const update = useUpdateBlockType();
	const remove = useDeleteBlockType();

	const close = () => {
		setEditing(null);
		setError(undefined);
	};

	return (
		<div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6">
			<header className="mb-6 flex items-center gap-3">
				<h1 className="mr-auto text-xl font-semibold tracking-tight text-cream-100">Block types</h1>
				{editing !== "new" && (
					<Button onClick={() => setEditing("new")}>
						<Plus />
						New block type
					</Button>
				)}
			</header>

			{editing === "new" && (
				<section aria-label="New block type" className="mb-6 rounded-lg bg-card p-5">
					<BlockTypeForm
						submitLabel="Create block type"
						serverError={error}
						onCancel={data.data.length ? close : undefined}
						onSubmit={(body) =>
							create
								.mutateAsync({ body })
								.then(refresh)
								.then(close)
								.catch((e) => setError(problemMessage(e)))
						}
					/>
				</section>
			)}

			{data.data.length === 0 && editing !== "new" && (
				<p className="rounded-lg bg-card px-5 py-8 text-sm text-muted-foreground">
					No block types yet. Make one to start placing blocks on your week.
				</p>
			)}

			<ul className="grid gap-2">
				{data.data.map((t: BlockType) =>
					editing === t.id ? (
						<li key={t.id} className="rounded-lg bg-card p-5">
							<BlockTypeForm
								initial={t}
								submitLabel="Save"
								serverError={error}
								onCancel={close}
								onSubmit={(body) =>
									update
										.mutateAsync({ path: { id: t.id }, body })
										.then(refresh)
										.then(close)
										.catch((e) => setError(problemMessage(e)))
								}
							/>
						</li>
					) : (
						<li key={t.id} className="flex items-center gap-3 rounded-lg bg-card px-4 py-3">
							<span className={cn("size-3 shrink-0 rounded-full", kindStyle[t.kind].swatch)} aria-hidden />
							<div className="mr-auto min-w-0">
								<p className="truncate font-semibold text-cream-100">{t.name}</p>
								<p className="text-xs text-muted-foreground">
									{kindStyle[t.kind].label} · {formatMinutes(t.defaultDurationMin)}
									{t.kcalPerHour ? ` · ${t.kcalPerHour} kcal/h` : ""}
									{t.eating ? " · eating" : ""}
								</p>
							</div>
							<span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
								{t.notify ? <Bell className="size-3.5" /> : <BellOff className="size-3.5" />}
								{t.notify ? `${t.notifyLeadMin} min before` : "No reminder"}
							</span>
							<Button variant="ghost" size="icon-lg" aria-label={`Edit ${t.name}`} onClick={() => setEditing(t.id)}>
								<Pencil />
							</Button>
							<Button
								variant="ghost"
								size="icon-lg"
								aria-label={`Delete ${t.name}`}
								onClick={() =>
									remove
										.mutateAsync({ path: { id: t.id } })
										.then(refresh)
										.then(() => toast.success(`Deleted ${t.name}`))
										.catch((e) => toast.error(problemMessage(e)))
								}
							>
								<Trash2 />
							</Button>
						</li>
					),
				)}
			</ul>
		</div>
	);
}
