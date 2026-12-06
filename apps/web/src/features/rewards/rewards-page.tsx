import {
	type Reward,
	useCreateReward,
	useDeleteRedemption,
	useDeleteReward,
	useGetKcalBalanceSuspense,
	useGetRewardSettingsSuspense,
	useListRedemptionsSuspense,
	useListRewardsSuspense,
	usePutRewardSettings,
	useRedeemReward,
	useUpdateReward,
} from "@mylife/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Pencil, Plus, Trash2, Undo2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { problemMessage } from "@/lib/problem";
import { RewardForm } from "./reward-form";

export const kcal = (n: number) => `${n.toLocaleString("en-GB")} kcal`;

export function RewardsPage() {
	const queryClient = useQueryClient();
	const { data: balance } = useGetKcalBalanceSuspense();
	const { data: menu } = useListRewardsSuspense();
	const { data: history } = useListRedemptionsSuspense();
	const [editing, setEditing] = useState<string | "new" | null>(null);
	const [error, setError] = useState<string>();

	// Balance, menu prices and history all move together; refetch everything after any change.
	const refresh = () =>
		Promise.all(
			["/v1/rewards", "/v1/rewards/balance", "/v1/redemptions", "/v1/reward-settings"].map((url) =>
				queryClient.invalidateQueries({ queryKey: [{ url }] }),
			),
		);
	const create = useCreateReward();
	const update = useUpdateReward();
	const remove = useDeleteReward();
	const redeem = useRedeemReward();
	const refund = useDeleteRedemption();

	const close = () => {
		setEditing(null);
		setError(undefined);
	};
	const undo = (id: string) =>
		refund
			.mutateAsync({ path: { id } })
			.then(refresh)
			.catch((e) => toast.error(problemMessage(e)));
	const redeemOne = (r: Reward) =>
		redeem
			.mutateAsync({ path: { id: r.id } })
			.then(async (red) => {
				await refresh();
				const action = { label: "Undo", onClick: () => void undo(red.id) };
				if (red.emailStatus === "failed") toast.warning(`Redeemed ${r.name}, but the email didn't send.`, { action });
				else toast.success(`Enjoy your ${r.name}! −${kcal(red.price)}`, { action });
			})
			.catch((e) => toast.error(problemMessage(e)));

	return (
		<div className="mx-auto grid w-full max-w-3xl min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-8 px-4 py-6 md:px-6">
			<header className="grid gap-4">
				<h1 className="text-xl font-semibold tracking-tight text-cream-100">Rewards</h1>
				<section aria-label="kcal balance" className="flex flex-wrap items-end gap-x-8 gap-y-3 rounded-lg bg-card p-5">
					<div className="mr-auto">
						<p className="text-sm text-muted-foreground">Balance</p>
						<p className="text-3xl font-semibold tabular-nums text-cream-100" data-testid="kcal-balance">
							{kcal(balance.balance)}
						</p>
						<p className="text-xs text-muted-foreground">
							{kcal(balance.earned)} earned · {kcal(balance.spent)} spent
						</p>
					</div>
					<MultiplierForm onSaved={refresh} />
				</section>
			</header>

			<section aria-labelledby="menu-heading" className="flex flex-col gap-3">
				<div className="flex items-center gap-3">
					<h2 id="menu-heading" className="mr-auto text-base font-semibold text-cream-100">
						Menu
					</h2>
					{editing !== "new" && (
						<Button onClick={() => setEditing("new")}>
							<Plus />
							Add reward
						</Button>
					)}
				</div>
				{editing === "new" && (
					<div className="rounded-lg bg-card p-5">
						<RewardForm
							submitLabel="Add reward"
							serverError={error}
							onCancel={close}
							onSubmit={(body) =>
								create
									.mutateAsync({ body })
									.then(refresh)
									.then(close)
									.catch((e) => setError(problemMessage(e)))
							}
						/>
					</div>
				)}
				{menu.data.length === 0 && editing !== "new" && (
					<p className="rounded-lg bg-card px-5 py-8 text-sm text-muted-foreground">
						No rewards yet. Add a takeaway and the kcal its meal has.
					</p>
				)}
				<ul className="flex flex-col gap-2">
					{menu.data.map((r) =>
						editing === r.id ? (
							<li key={r.id} className="rounded-lg bg-card p-5">
								<RewardForm
									initial={{ name: r.name, kcal: r.kcal, url: r.url }}
									submitLabel="Save"
									serverError={error}
									onCancel={close}
									onSubmit={(body) =>
										update
											.mutateAsync({ path: { id: r.id }, body })
											.then(refresh)
											.then(close)
											.catch((e) => setError(problemMessage(e)))
									}
								/>
							</li>
						) : (
							<li key={r.id} className="flex items-center gap-2 rounded-lg bg-card px-4 py-3 sm:gap-3">
								<div className="mr-auto min-w-0">
									<p className="truncate font-semibold text-cream-100">{r.name}</p>
									<p className="text-xs text-muted-foreground" id={`price-${r.id}`}>
										{kcal(r.price)}
										{r.price !== r.kcal && ` (meal ${kcal(r.kcal)})`}
										{r.price > balance.balance && ` · ${kcal(r.price - balance.balance)} to go`}
									</p>
								</div>
								<Button
									disabled={r.price > balance.balance || redeem.isPending}
									aria-describedby={`price-${r.id}`}
									onClick={() => redeemOne(r)}
								>
									Redeem<span className="sr-only"> {r.name}</span>
								</Button>
								<Button variant="ghost" size="icon-lg" aria-label={`Edit ${r.name}`} onClick={() => setEditing(r.id)}>
									<Pencil />
								</Button>
								<Button
									variant="ghost"
									size="icon-lg"
									aria-label={`Delete ${r.name}`}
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
						),
					)}
				</ul>
			</section>

			<CcSection onSaved={refresh} />

			<section aria-labelledby="history-heading" className="flex flex-col gap-3">
				<h2 id="history-heading" className="text-base font-semibold text-cream-100">
					History
				</h2>
				{history.data.length === 0 ? (
					<p className="text-sm text-muted-foreground">Nothing redeemed yet.</p>
				) : (
					<ul className="flex flex-col gap-1">
						{history.data.map((h) => (
							<li key={h.id} className="flex items-center gap-x-3 rounded-md px-2 py-1.5 text-sm">
								<span className="shrink-0 text-muted-foreground">
									{format(new Date(h.createdAt), "EEE d MMM HH:mm")}
								</span>
								<span className="mr-auto min-w-0 truncate text-cream-100">{h.name}</span>
								{h.emailStatus === "failed" && <span className="text-xs text-amber">email failed</span>}
								<span className="tabular-nums text-muted-foreground">−{kcal(h.price)}</span>
								<Button
									variant="ghost"
									size="icon-lg"
									aria-label={`Delete ${h.name} on ${format(new Date(h.createdAt), "EEE d MMM HH:mm")} and refund it`}
									onClick={() => undo(h.id)}
								>
									<Undo2 />
								</Button>
							</li>
						))}
					</ul>
				)}
			</section>
		</div>
	);
}

function MultiplierForm({ onSaved }: { onSaved: () => Promise<unknown> }) {
	const { data } = useGetRewardSettingsSuspense();
	const save = usePutRewardSettings();
	const [value, setValue] = useState(String(data.multiplier));
	return (
		<form
			className="flex items-end gap-2"
			onSubmit={(e) => {
				e.preventDefault();
				save
					.mutateAsync({ body: { ...data, multiplier: Number(value) } })
					.then(onSaved)
					.then(() => toast.success("Menu repriced"))
					.catch((err) => toast.error(problemMessage(err)));
			}}
		>
			<label className="grid gap-1 text-sm text-muted-foreground" htmlFor="rw-multiplier">
				Price multiplier
				<Input
					id="rw-multiplier"
					type="number"
					inputMode="decimal"
					step={0.1}
					min={0.1}
					max={5}
					className="w-24"
					value={value}
					onChange={(e) => setValue(e.target.value)}
				/>
			</label>
			<Button type="submit" variant="secondary" disabled={save.isPending || Number(value) === data.multiplier}>
				Save
			</Button>
		</form>
	);
}

/** Addresses always cc'd on the redeem email. */
function CcSection({ onSaved }: { onSaved: () => Promise<unknown> }) {
	const { data } = useGetRewardSettingsSuspense();
	const save = usePutRewardSettings();
	const [email, setEmail] = useState("");
	const [error, setError] = useState<string>();
	const put = (cc: string[]) =>
		save
			.mutateAsync({ body: { ...data, cc } })
			.then(onSaved)
			.then(() => {
				setEmail("");
				setError(undefined);
			})
			.catch((err) => setError(problemMessage(err)));
	return (
		<section aria-labelledby="cc-heading" className="flex flex-col gap-3">
			<div>
				<h2 id="cc-heading" className="text-base font-semibold text-cream-100">
					Email
				</h2>
				<p className="text-sm text-muted-foreground">Every redeem emails you. These people are always cc'd.</p>
			</div>
			{data.cc.length > 0 && (
				<ul className="flex flex-wrap gap-2">
					{data.cc.map((a) => (
						<li
							key={a}
							className="flex min-w-0 items-center gap-1 rounded-full bg-card py-1 pr-1 pl-3 text-sm text-cream-100"
						>
							<span className="truncate">{a}</span>
							<Button
								variant="ghost"
								size="icon-xs"
								aria-label={`Stop cc'ing ${a}`}
								onClick={() => put(data.cc.filter((x) => x !== a))}
							>
								<X />
							</Button>
						</li>
					))}
				</ul>
			)}
			<form
				className="flex min-w-0 gap-2"
				noValidate
				onSubmit={(e) => {
					e.preventDefault();
					const a = email.trim().toLowerCase();
					if (a) put([...data.cc, a]);
				}}
			>
				<label htmlFor="rw-cc" className="sr-only">
					Email to cc
				</label>
				<Input
					id="rw-cc"
					type="email"
					inputMode="email"
					autoComplete="off"
					placeholder="name@example.com"
					className="min-w-0 max-w-72"
					value={email}
					onChange={(e) => setEmail(e.target.value)}
					aria-invalid={Boolean(error)}
					aria-describedby={error ? "rw-cc-error" : undefined}
				/>
				<Button type="submit" variant="secondary" disabled={save.isPending}>
					Add cc
				</Button>
			</form>
			{error && (
				<p id="rw-cc-error" role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
		</section>
	);
}
