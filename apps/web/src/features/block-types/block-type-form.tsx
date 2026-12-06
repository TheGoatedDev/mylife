import { zodResolver } from "@hookform/resolvers/zod";
import { type BlockTypeInput, blockKinds, blockTypeInputSchema } from "@mylife/contracts";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { kindStyle } from "./kind";

export const emptyBlockType: BlockTypeInput = {
	name: "",
	kind: "body",
	defaultDurationMin: 60,
	notify: true,
	notifyLeadMin: 5,
	kcalPerHour: null,
	eating: false,
};

export function BlockTypeForm({
	initial = emptyBlockType,
	submitLabel,
	onSubmit,
	onCancel,
	serverError,
}: {
	initial?: BlockTypeInput;
	submitLabel: string;
	onSubmit: (values: BlockTypeInput) => Promise<unknown>;
	onCancel?: () => void;
	serverError?: string;
}) {
	const form = useForm<BlockTypeInput>({ resolver: zodResolver(blockTypeInputSchema), defaultValues: initial });
	const notify = form.watch("notify");

	return (
		<form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-5">
			<FieldGroup className="grid gap-4 sm:grid-cols-2">
				<Controller
					name="name"
					control={form.control}
					render={({ field, fieldState }) => (
						<Field data-invalid={fieldState.invalid}>
							<FieldLabel htmlFor="bt-name">Name</FieldLabel>
							<Input {...field} id="bt-name" placeholder="Workout" aria-invalid={fieldState.invalid} />
							{fieldState.error && <FieldError errors={[fieldState.error]} />}
						</Field>
					)}
				/>
				<Controller
					name="kind"
					control={form.control}
					render={({ field }) => (
						<fieldset className="grid gap-2">
							<legend className="mb-2 text-sm font-medium">Kind</legend>
							<div className="flex gap-2" role="radiogroup" aria-label="Kind">
								{blockKinds.map((k) => (
									<label
										key={k}
										className={cn(
											"flex h-9 flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border border-input text-sm text-muted-foreground has-checked:border-cream-200 has-checked:text-cream-100 has-focus-visible:outline-2 has-focus-visible:outline-ring",
										)}
									>
										<input
											type="radio"
											className="sr-only"
											name={field.name}
											value={k}
											checked={field.value === k}
											onChange={() => field.onChange(k)}
										/>
										<span className={cn("size-3 rounded-full", kindStyle[k].swatch)} />
										{kindStyle[k].label}
									</label>
								))}
							</div>
						</fieldset>
					)}
				/>
				<Controller
					name="defaultDurationMin"
					control={form.control}
					render={({ field, fieldState }) => (
						<Field data-invalid={fieldState.invalid}>
							<FieldLabel htmlFor="bt-duration">Default length (minutes)</FieldLabel>
							<Input
								id="bt-duration"
								type="number"
								inputMode="numeric"
								step={15}
								min={15}
								max={720}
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
					name="kcalPerHour"
					control={form.control}
					render={({ field, fieldState }) => (
						<Field data-invalid={fieldState.invalid}>
							<FieldLabel htmlFor="bt-kcal">kcal per hour (optional)</FieldLabel>
							<Input
								id="bt-kcal"
								type="number"
								inputMode="numeric"
								min={1}
								max={3000}
								placeholder="Earns nothing"
								value={field.value ?? ""}
								// Empty means no rate: blocks of this type earn nothing when done.
								onChange={(e) => field.onChange(Number.isNaN(e.target.valueAsNumber) ? null : e.target.valueAsNumber)}
								onBlur={field.onBlur}
								aria-invalid={fieldState.invalid}
								aria-describedby="bt-kcal-hint"
							/>
							<p id="bt-kcal-hint" className="text-xs text-muted-foreground">
								Prefills the kcal you earn when you mark a block done.
							</p>
							{fieldState.error && <FieldError errors={[fieldState.error]} />}
						</Field>
					)}
				/>
				<Controller
					name="eating"
					control={form.control}
					render={({ field }) => (
						<div className="grid content-start gap-1.5">
							<label htmlFor="bt-eating" className="flex items-center gap-3 text-sm font-medium">
								<Switch
									id="bt-eating"
									checked={field.value ?? false}
									onCheckedChange={field.onChange}
									aria-describedby="bt-eating-hint"
								/>
								Eating
							</label>
							<p id="bt-eating-hint" className="text-xs text-muted-foreground">
								A meal: “Plan week” keeps it out of planned fasts.
							</p>
						</div>
					)}
				/>
				<div className="grid gap-3">
					<Controller
						name="notify"
						control={form.control}
						render={({ field }) => (
							<label htmlFor="bt-notify" className="flex items-center gap-3 text-sm font-medium">
								<Switch id="bt-notify" checked={field.value} onCheckedChange={field.onChange} />
								Remind me before it starts
							</label>
						)}
					/>
					<Controller
						name="notifyLeadMin"
						control={form.control}
						render={({ field, fieldState }) => (
							<Field data-invalid={fieldState.invalid} data-disabled={!notify}>
								<FieldLabel htmlFor="bt-lead">Minutes before</FieldLabel>
								<Input
									id="bt-lead"
									type="number"
									inputMode="numeric"
									min={0}
									max={120}
									disabled={!notify}
									value={Number.isNaN(field.value) ? "" : field.value}
									onChange={(e) => field.onChange(e.target.valueAsNumber)}
									onBlur={field.onBlur}
									aria-invalid={fieldState.invalid}
								/>
								{fieldState.error && <FieldError errors={[fieldState.error]} />}
							</Field>
						)}
					/>
				</div>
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
				{onCancel && (
					<Button type="button" variant="ghost" onClick={onCancel}>
						Cancel
					</Button>
				)}
			</div>
		</form>
	);
}
