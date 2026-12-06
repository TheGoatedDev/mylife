import type { BlockType } from "@mylife/api-client";
import { BUSY, type RuleParams, ruleParamsSchema, weekdays } from "@mylife/contracts";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

type Kind = RuleParams["type"];
const kinds: { kind: Kind; label: string; hint: string }[] = [
	{ kind: "quota", label: "Goal", hint: "How much of a block type “Plan week” should fit in." },
	{ kind: "container", label: "Container", hint: "A frame like Work that “Plan week” puts on set days and hours." },
	{
		kind: "repeat-inside",
		label: "Repeat inside",
		hint: "Fill a container with blocks and breaks (walking pad in Work).",
	},
	{ kind: "follows", label: "Follows", hint: "Placing one block adds another right after it." },
	{ kind: "precedes", label: "Comes before", hint: "Placing one block adds another right before it." },
	{ kind: "gap", label: "Keep apart", hint: "Two block types need time between them." },
	{ kind: "window", label: "Time window", hint: "A block type belongs to certain hours and days." },
	{ kind: "overlap-allow", label: "Can overlap", hint: "Two block types (or busy time) may run at the same time." },
	{ kind: "fast", label: "Fast", hint: "“Plan week” plans a fast and keeps eating block types out of it." },
];

/** Every field any rule type uses; the schema picks the ones for the chosen type. */
type Draft = {
	type: Kind;
	a: string;
	b: string;
	gapMin: number;
	days: string[];
	start: string;
	end: string;
	hard: boolean;
	amount: number;
	unit: "blocks" | "minutes";
	period: "week" | "day";
	priority: number;
	full: boolean;
	lengthMin: number;
	gapMaxMin: number;
	cap: number;
	hours: number;
};

const NONE = "none";

const toParams = (d: Draft): unknown => {
	switch (d.type) {
		case "follows":
			return { type: d.type, blockTypeId: d.a, followerTypeId: d.b, gapMin: d.gapMin };
		case "precedes":
			return { type: d.type, blockTypeId: d.a, precederTypeId: d.b, gapMin: d.gapMin };
		case "gap":
			return { type: d.type, a: d.a, b: d.b, minGapMin: d.gapMin };
		case "window":
			return { type: d.type, blockTypeId: d.a, days: d.days, start: d.start, end: d.end, hard: d.hard };
		case "overlap-allow":
			return { type: d.type, a: d.a, b: d.b, full: d.full };
		case "quota":
			return { type: d.type, blockTypeId: d.a, amount: d.amount, unit: d.unit, period: d.period, priority: d.priority };
		case "container":
			return {
				type: d.type,
				blockTypeId: d.a,
				days: d.days,
				start: d.start,
				end: d.end,
				cutBy: d.b && d.b !== NONE ? [d.b] : [],
			};
		case "repeat-inside":
			return {
				type: d.type,
				blockTypeId: d.a,
				containerTypeId: d.b,
				lengthMin: d.lengthMin,
				gapMin: d.gapMin,
				gapMaxMin: d.gapMaxMin,
				...(Number.isNaN(d.cap) ? {} : { capMinPerDay: d.cap }),
			};
		case "fast":
			return { type: d.type, hours: d.hours, days: d.days, startBy: d.start };
	}
};

const labels: Record<Kind, { a: string; b?: string; gap?: string }> = {
	follows: { a: "When I place", b: "Add after it", gap: "Minutes between" },
	precedes: { a: "When I place", b: "Add before it", gap: "Minutes between" },
	gap: { a: "Keep", b: "Away from", gap: "At least (minutes)" },
	window: { a: "Block type" },
	"overlap-allow": { a: "Let", b: "Overlap" },
	quota: { a: "Block type" },
	container: { a: "Block type", b: "Split by (optional)" },
	"repeat-inside": { a: "Repeat", b: "Inside" },
	fast: { a: "" },
};

export function RuleForm({
	types,
	onSubmit,
	onCancel,
	serverError,
}: {
	types: BlockType[];
	onSubmit: (params: RuleParams) => Promise<unknown>;
	onCancel?: () => void;
	serverError?: string;
}) {
	const [d, setD] = useState<Draft>({
		type: "follows",
		a: types[0]?.id ?? "",
		b: types[1]?.id ?? "",
		gapMin: 0,
		days: ["mon", "tue", "wed", "thu", "fri"],
		start: "09:00",
		end: "17:00",
		hard: true,
		amount: 3,
		unit: "blocks",
		period: "week",
		priority: 1,
		full: true,
		lengthMin: 60,
		gapMaxMin: 60,
		cap: Number.NaN,
		hours: 16,
	});
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [saving, setSaving] = useState(false);
	const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
	const l = labels[d.type];
	// The form's "a"/"b"/"gapMin" map to differently named params per type; show errors on the field the user sees.
	const field = (path: string) =>
		({
			blockTypeId: "a",
			followerTypeId: "b",
			precederTypeId: "b",
			containerTypeId: "b",
			minGapMin: "gapMin",
			startBy: "start",
		})[path] ?? path;

	const submit = async (e: { preventDefault(): void }) => {
		e.preventDefault();
		const parsed = ruleParamsSchema.safeParse(toParams(d));
		if (!parsed.success) {
			setErrors(Object.fromEntries(parsed.error.issues.map((i) => [field(String(i.path[0] ?? "")), i.message])));
			return;
		}
		setErrors({});
		setSaving(true);
		await onSubmit(parsed.data).finally(() => setSaving(false));
	};

	const typeSelect = (id: string, key: "a" | "b", label: string, withBusy = false, withNone = false) => (
		<Field data-invalid={Boolean(errors[key])}>
			<FieldLabel htmlFor={id}>{label}</FieldLabel>
			<Select value={d[key]} onValueChange={(v) => set({ [key]: v })}>
				<SelectTrigger id={id} className="w-full" aria-invalid={Boolean(errors[key])}>
					<SelectValue placeholder="Pick a block type" />
				</SelectTrigger>
				<SelectContent>
					{types.map((t) => (
						<SelectItem key={t.id} value={t.id}>
							{t.name}
						</SelectItem>
					))}
					{withBusy && <SelectItem value={BUSY}>Busy time (calendars)</SelectItem>}
					{withNone && <SelectItem value={NONE}>None</SelectItem>}
				</SelectContent>
			</Select>
			{errors[key] && <FieldError>{errors[key]}</FieldError>}
		</Field>
	);

	return (
		<form onSubmit={submit} noValidate className="grid gap-5">
			<fieldset className="grid gap-2">
				<legend className="mb-2 text-sm font-medium">Rule</legend>
				<div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Rule">
					{kinds.map((k) => (
						<label
							key={k.kind}
							className="flex cursor-pointer gap-3 rounded-md border border-input p-3 text-sm has-checked:border-cream-200 has-focus-visible:outline-2 has-focus-visible:outline-ring"
						>
							<input
								type="radio"
								name="rule-kind"
								className="mt-1 accent-[var(--tide)]"
								checked={d.type === k.kind}
								onChange={() => {
									set({
										type: k.kind,
										gapMin: k.kind === "gap" ? 60 : k.kind === "repeat-inside" ? 30 : 0,
										...(k.kind === "container" && { b: NONE }),
										...(k.kind === "fast" && { start: "20:00" }),
									});
									setErrors({});
								}}
							/>
							<span>
								<span className="block font-semibold text-cream-100">{k.label}</span>
								<span className="text-muted-foreground">{k.hint}</span>
							</span>
						</label>
					))}
				</div>
			</fieldset>

			{d.type === "fast" ? (
				<div className="grid gap-4 sm:grid-cols-2">
					<Field data-invalid={Boolean(errors.hours)}>
						<FieldLabel htmlFor="rule-hours">Hours</FieldLabel>
						<Input
							id="rule-hours"
							type="number"
							inputMode="numeric"
							min={12}
							max={72}
							value={Number.isNaN(d.hours) ? "" : d.hours}
							onChange={(e) => set({ hours: e.target.valueAsNumber })}
							aria-invalid={Boolean(errors.hours)}
						/>
						{errors.hours && <FieldError>{errors.hours}</FieldError>}
					</Field>
					<Field data-invalid={Boolean(errors.start)}>
						<FieldLabel htmlFor="rule-start-by">Start by</FieldLabel>
						<Input
							id="rule-start-by"
							type="time"
							step={900}
							value={d.start}
							onChange={(e) => set({ start: e.target.value })}
							aria-invalid={Boolean(errors.start)}
						/>
						<FieldDescription>A meal you pinned later pushes the fast back.</FieldDescription>
						{errors.start && <FieldError>{errors.start}</FieldError>}
					</Field>
				</div>
			) : (
				<div className="grid gap-4 sm:grid-cols-2">
					{typeSelect("rule-a", "a", l.a, d.type === "overlap-allow")}
					{l.b && typeSelect("rule-b", "b", l.b, d.type === "overlap-allow", d.type === "container")}
					{l.gap && (
						<Field data-invalid={Boolean(errors.gapMin)}>
							<FieldLabel htmlFor="rule-gap">{l.gap}</FieldLabel>
							<Input
								id="rule-gap"
								type="number"
								inputMode="numeric"
								step={15}
								min={0}
								value={Number.isNaN(d.gapMin) ? "" : d.gapMin}
								onChange={(e) => set({ gapMin: e.target.valueAsNumber })}
								aria-invalid={Boolean(errors.gapMin)}
							/>
							{errors.gapMin && <FieldError>{errors.gapMin}</FieldError>}
						</Field>
					)}
				</div>
			)}

			{d.type === "overlap-allow" && (
				<label htmlFor="rule-full" className="flex items-center gap-3 text-sm font-medium">
					<Switch id="rule-full" checked={d.full} onCheckedChange={(full) => set({ full })} />
					Only fully inside: the first block must start and end within the second
				</label>
			)}

			{d.type === "quota" && (
				<div className="grid gap-4 sm:grid-cols-3">
					<Field data-invalid={Boolean(errors.amount)}>
						<FieldLabel htmlFor="rule-amount">{d.unit === "blocks" ? "Times" : "Minutes"}</FieldLabel>
						<Input
							id="rule-amount"
							type="number"
							inputMode="numeric"
							min={1}
							step={d.unit === "blocks" ? 1 : 15}
							value={Number.isNaN(d.amount) ? "" : d.amount}
							onChange={(e) => set({ amount: e.target.valueAsNumber })}
							aria-invalid={Boolean(errors.amount)}
						/>
						{errors.amount && <FieldError>{errors.amount}</FieldError>}
					</Field>
					<Field>
						<FieldLabel htmlFor="rule-unit">Count</FieldLabel>
						<Select value={d.unit} onValueChange={(unit) => set({ unit: unit as Draft["unit"] })}>
							<SelectTrigger id="rule-unit" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="blocks">Blocks</SelectItem>
								<SelectItem value="minutes">Minutes</SelectItem>
							</SelectContent>
						</Select>
					</Field>
					<Field>
						<FieldLabel htmlFor="rule-period">Per</FieldLabel>
						<Select value={d.period} onValueChange={(period) => set({ period: period as Draft["period"] })}>
							<SelectTrigger id="rule-period" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="week">Week</SelectItem>
								<SelectItem value="day">Day</SelectItem>
							</SelectContent>
						</Select>
					</Field>
					<Field data-invalid={Boolean(errors.priority)}>
						<FieldLabel htmlFor="rule-priority">Priority</FieldLabel>
						<Input
							id="rule-priority"
							type="number"
							inputMode="numeric"
							min={1}
							max={99}
							value={Number.isNaN(d.priority) ? "" : d.priority}
							onChange={(e) => set({ priority: e.target.valueAsNumber })}
							aria-invalid={Boolean(errors.priority)}
						/>
						<FieldDescription>1 fills first.</FieldDescription>
						{errors.priority && <FieldError>{errors.priority}</FieldError>}
					</Field>
				</div>
			)}

			{d.type === "repeat-inside" && (
				<div className="grid gap-4 sm:grid-cols-4">
					{(
						[
							["lengthMin", "Block (minutes)", 15],
							["gapMin", "Shortest break", 15],
							["gapMaxMin", "Longest break", 15],
							["cap", "Daily cap (optional)", 15],
						] as const
					).map(([key, label, step]) => (
						<Field key={key} data-invalid={Boolean(errors[key === "cap" ? "capMinPerDay" : key])}>
							<FieldLabel htmlFor={`rule-${key}`}>{label}</FieldLabel>
							<Input
								id={`rule-${key}`}
								type="number"
								inputMode="numeric"
								step={step}
								min={0}
								value={Number.isNaN(d[key]) ? "" : d[key]}
								onChange={(e) => set({ [key]: e.target.valueAsNumber })}
							/>
							{errors[key === "cap" ? "capMinPerDay" : key] && (
								<FieldError>{errors[key === "cap" ? "capMinPerDay" : key]}</FieldError>
							)}
						</Field>
					))}
				</div>
			)}

			{(d.type === "window" || d.type === "container" || d.type === "fast") && (
				<div className="grid gap-4">
					<fieldset>
						<legend className="mb-2 text-sm font-medium">Days</legend>
						<div className="flex flex-wrap gap-2">
							{weekdays.map((day) => (
								<label
									key={day}
									className="flex h-9 min-w-12 cursor-pointer items-center justify-center rounded-md border border-input px-3 text-sm capitalize text-muted-foreground has-checked:border-cream-200 has-checked:text-cream-100 has-focus-visible:outline-2 has-focus-visible:outline-ring"
								>
									<input
										type="checkbox"
										className="sr-only"
										checked={d.days.includes(day)}
										onChange={(e) =>
											set({ days: e.target.checked ? [...d.days, day] : d.days.filter((x) => x !== day) })
										}
									/>
									{day}
								</label>
							))}
						</div>
						{errors.days && <FieldError>{errors.days}</FieldError>}
					</fieldset>
					{d.type !== "fast" && (
						<div className="grid grid-cols-2 gap-3 sm:max-w-sm">
							<Field>
								<FieldLabel htmlFor="rule-start">From</FieldLabel>
								<Input
									id="rule-start"
									type="time"
									step={900}
									value={d.start}
									onChange={(e) => set({ start: e.target.value })}
								/>
							</Field>
							<Field data-invalid={Boolean(errors.end)}>
								<FieldLabel htmlFor="rule-end">To</FieldLabel>
								<Input
									id="rule-end"
									type="time"
									step={900}
									value={d.end}
									onChange={(e) => set({ end: e.target.value })}
								/>
								{errors.end && <FieldError>{errors.end}</FieldError>}
							</Field>
						</div>
					)}
					{d.type === "window" && (
						<>
							<label htmlFor="rule-hard" className="flex items-center gap-3 text-sm font-medium">
								<Switch id="rule-hard" checked={d.hard} onCheckedChange={(hard) => set({ hard })} />
								Hard: warn when a block is placed outside it
							</label>
							<FieldDescription>Soft windows are preferences for “Plan week”; they never warn.</FieldDescription>
						</>
					)}
				</div>
			)}

			{serverError && (
				<p role="alert" className="rounded-md bg-amber-soft px-3 py-2 text-sm text-cream-100">
					{serverError}
				</p>
			)}
			<div className="flex gap-2">
				<Button type="submit" disabled={saving}>
					{saving ? "Saving…" : "Add rule"}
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
