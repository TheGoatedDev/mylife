import { zodResolver } from "@hookform/resolvers/zod";
import { useLookupMenuKcal } from "@mylife/api-client";
import { type RewardInput, rewardInputSchema } from "@mylife/contracts";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { problemMessage } from "@/lib/problem";

export const emptyReward: RewardInput = { name: "", kcal: Number.NaN, url: null };

export function RewardForm({
	initial = emptyReward,
	submitLabel,
	onSubmit,
	onCancel,
	serverError,
}: {
	initial?: RewardInput;
	submitLabel: string;
	onSubmit: (values: RewardInput) => Promise<unknown>;
	onCancel: () => void;
	serverError?: string;
}) {
	const form = useForm<RewardInput>({ resolver: zodResolver(rewardInputSchema), defaultValues: initial });
	const lookup = useLookupMenuKcal();
	const [found, setFound] = useState<string>();
	const fetchKcal = async () => {
		setFound(undefined);
		form.clearErrors("url");
		const url = form.getValues("url");
		if (!url) return form.setError("url", { message: "Paste the menu link first" });
		try {
			const { kcal } = await lookup.mutateAsync({ body: { url } });
			if (kcal === null) return setFound("No kcal found on that page. Type it in.");
			form.setValue("kcal", kcal, { shouldValidate: true });
			setFound(`Found ${kcal.toLocaleString("en-GB")} kcal. Check it matches your meal.`);
		} catch (err) {
			form.setError("url", { message: problemMessage(err, "Couldn't read that menu") });
		}
	};

	return (
		<form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-5">
			<FieldGroup className="grid gap-4">
				<Controller
					name="name"
					control={form.control}
					render={({ field, fieldState }) => (
						<Field data-invalid={fieldState.invalid}>
							<FieldLabel htmlFor="rw-name">Takeaway</FieldLabel>
							<Input {...field} id="rw-name" placeholder="Pizza" aria-invalid={fieldState.invalid} />
							{fieldState.error && <FieldError errors={[fieldState.error]} />}
						</Field>
					)}
				/>
				<Controller
					name="url"
					control={form.control}
					render={({ field, fieldState }) => (
						<Field data-invalid={fieldState.invalid}>
							<FieldLabel htmlFor="rw-url">Menu link (optional)</FieldLabel>
							<div className="flex gap-2">
								<Input
									id="rw-url"
									type="url"
									inputMode="url"
									placeholder="https://…"
									value={field.value ?? ""}
									onChange={(e) => field.onChange(e.target.value.trim() || null)}
									onBlur={field.onBlur}
									aria-invalid={fieldState.invalid}
								/>
								<Button type="button" variant="secondary" onClick={fetchKcal} disabled={lookup.isPending}>
									{lookup.isPending ? "Fetching…" : "Fetch kcal"}
								</Button>
							</div>
							{fieldState.error && <FieldError errors={[fieldState.error]} />}
							<p role="status" className="text-xs text-muted-foreground empty:hidden">
								{found}
							</p>
						</Field>
					)}
				/>
				<Controller
					name="kcal"
					control={form.control}
					render={({ field, fieldState }) => (
						<Field data-invalid={fieldState.invalid}>
							<FieldLabel htmlFor="rw-kcal">Meal kcal</FieldLabel>
							<Input
								id="rw-kcal"
								type="number"
								inputMode="numeric"
								min={1}
								className="w-32"
								value={Number.isNaN(field.value) ? "" : field.value}
								onChange={(e) => field.onChange(e.target.valueAsNumber)}
								onBlur={field.onBlur}
								aria-invalid={fieldState.invalid}
							/>
							{fieldState.error && <FieldError errors={[fieldState.error]} />}
						</Field>
					)}
				/>
			</FieldGroup>
			{serverError && (
				<p role="alert" className="rounded-md bg-amber-soft px-3 py-2 text-sm text-cream-100">
					{serverError}
				</p>
			)}
			<div className="flex gap-2">
				<Button type="submit" disabled={form.formState.isSubmitting}>
					{submitLabel}
				</Button>
				<Button type="button" variant="ghost" onClick={onCancel}>
					Cancel
				</Button>
			</div>
		</form>
	);
}
