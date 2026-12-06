import { zodResolver } from "@hookform/resolvers/zod";
import { type RewardInput, rewardInputSchema } from "@mylife/contracts";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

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

	return (
		<form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-5">
			<FieldGroup className="grid gap-4 sm:grid-cols-[1fr_9rem]">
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
								value={Number.isNaN(field.value) ? "" : field.value}
								onChange={(e) => field.onChange(e.target.valueAsNumber)}
								onBlur={field.onBlur}
								aria-invalid={fieldState.invalid}
							/>
							{fieldState.error && <FieldError errors={[fieldState.error]} />}
						</Field>
					)}
				/>
				<Controller
					name="url"
					control={form.control}
					render={({ field, fieldState }) => (
						<Field data-invalid={fieldState.invalid} className="sm:col-span-2">
							<FieldLabel htmlFor="rw-url">Menu link (optional)</FieldLabel>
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
