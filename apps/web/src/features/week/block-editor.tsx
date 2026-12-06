import type { BlockType } from "@mylife/api-client";
import { blockDoneSchema, blockInputSchema, eventInputSchema, kcalFor } from "@mylife/contracts";
import { format, parse } from "date-fns";
import { Check, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { kindStyle } from "@/features/block-types/kind";
import { cn } from "@/lib/utils";
import type { Span } from "./use-week-blocks";

/** Where the popover sits: the block or button that opened it, or the spot just drawn on the grid. */
type Anchor = { getBoundingClientRect(): DOMRect };
type Common = {
	id?: string;
	span: Span;
	anchor: Anchor /** Gets focus back when the editor closes. */;
	returnFocus?: HTMLElement;
};
export type Editing =
	| (Common & { kind: "block"; blockTypeId: string; doneAt?: string | null; kcal?: number | null })
	| (Common & { kind: "event"; title: string; remind: boolean });
export type EditorResult =
	| { kind: "block"; blockTypeId: string; span: Span }
	| { kind: "event"; title: string; remind: boolean; span: Span };

const toDate = (day: string, hm: string) => parse(`${day} ${hm}`, "yyyy-MM-dd HH:mm", new Date());

/** Keyboard-friendly form for a block (type, day, start, end) or an event (title, day, start, end, reminder). */
export function BlockEditor({
	editing,
	types,
	onClose,
	onSave,
	onDelete,
	onDone,
	onUndone,
}: {
	editing: Editing | null;
	types: BlockType[];
	onClose: () => void;
	onSave: (result: EditorResult) => void;
	onDelete: (editing: Editing) => void;
	onDone: (id: string, kcal: number) => void;
	onUndone: (id: string) => void;
}) {
	// editing is cleared before the close animation ends, so remember where focus goes back to.
	const returnFocus = useRef<HTMLElement | null>(null);
	if (editing) returnFocus.current = editing.returnFocus ?? null;
	return (
		<Popover open={Boolean(editing)} onOpenChange={(open) => !open && onClose()}>
			{editing && <PopoverAnchor virtualRef={{ current: editing.anchor }} />}
			<PopoverContent
				side="right"
				align="start"
				className="w-72"
				collisionPadding={16}
				// No trigger element: hand focus back to the block or button that opened the editor.
				onCloseAutoFocus={(e) => {
					e.preventDefault();
					if (returnFocus.current?.isConnected) returnFocus.current.focus();
				}}
			>
				{editing && (
					<EditorForm
						key={`${editing.kind}-${editing.id ?? `new-${editing.span.start.toISOString()}`}`}
						editing={editing}
						types={types}
						onSave={onSave}
						onDelete={onDelete}
						onDone={onDone}
						onUndone={onUndone}
						onClose={onClose}
					/>
				)}
			</PopoverContent>
		</Popover>
	);
}

function EditorForm({
	editing,
	types,
	onSave,
	onDelete,
	onDone,
	onUndone,
	onClose,
}: {
	editing: Editing;
	types: BlockType[];
	onSave: (result: EditorResult) => void;
	onDelete: (editing: Editing) => void;
	onDone: (id: string, kcal: number) => void;
	onUndone: (id: string) => void;
	onClose: () => void;
}) {
	const isEvent = editing.kind === "event";
	const done = editing.kind === "block" && Boolean(editing.doneAt);
	const [typeId, setTypeId] = useState(editing.kind === "block" ? editing.blockTypeId : "");
	const [title, setTitle] = useState(editing.kind === "event" ? editing.title : "");
	const [remind, setRemind] = useState(editing.kind === "event" ? editing.remind : true);
	const [day, setDay] = useState(format(editing.span.start, "yyyy-MM-dd"));
	const [start, setStart] = useState(format(editing.span.start, "HH:mm"));
	const [end, setEnd] = useState(format(editing.span.end, "HH:mm"));
	const [error, setError] = useState<{ path: string; message: string }>();

	const submit = (e: { preventDefault(): void }) => {
		e.preventDefault();
		const startAt = toDate(day, start);
		let endAt = toDate(day, end);
		if (endAt <= startAt) endAt = new Date(endAt.getTime() + 86_400_000); // ends after midnight
		const times = {
			startsAt: Number.isNaN(startAt.getTime()) ? "" : startAt.toISOString(),
			endsAt: Number.isNaN(endAt.getTime()) ? "" : endAt.toISOString(),
		};
		const parsed = isEvent
			? eventInputSchema.safeParse({ title, remind, ...times })
			: blockInputSchema.safeParse({ blockTypeId: typeId, ...times });
		if (!parsed.success) {
			const issue = parsed.error.issues[0];
			setError({ path: String(issue?.path[0] ?? ""), message: issue?.message ?? "Check the times" });
			return;
		}
		const span = { start: startAt, end: endAt };
		onSave(
			isEvent ? { kind: "event", title: title.trim(), remind, span } : { kind: "block", blockTypeId: typeId, span },
		);
		onClose();
	};

	return (
		<form onSubmit={submit} noValidate className="grid gap-4">
			<h2 className="text-base font-semibold text-cream-100">
				{editing.id ? "Edit" : "New"} {isEvent ? "event" : "block"}
			</h2>
			<fieldset disabled={done} className="grid gap-4 disabled:opacity-70">
				{isEvent ? (
					<Field data-invalid={error?.path === "title"}>
						<FieldLabel htmlFor="be-title">Title</FieldLabel>
						<Input
							id="be-title"
							value={title}
							maxLength={80}
							onFocus={(e) => e.currentTarget.select()}
							onChange={(e) => setTitle(e.target.value)}
						/>
					</Field>
				) : (
					<Field>
						<FieldLabel htmlFor="be-type">Block type</FieldLabel>
						<Select value={typeId} onValueChange={setTypeId} disabled={done}>
							<SelectTrigger id="be-type" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{types.map((t) => (
									<SelectItem key={t.id} value={t.id}>
										<span className={cn("size-2.5 rounded-full", kindStyle[t.kind].swatch)} aria-hidden />
										{t.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</Field>
				)}
				<Field>
					<FieldLabel htmlFor="be-day">Day</FieldLabel>
					<Input id="be-day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
				</Field>
				<div className="grid grid-cols-2 gap-3">
					<Field data-invalid={error?.path === "startsAt"}>
						<FieldLabel htmlFor="be-start">Start</FieldLabel>
						<Input id="be-start" type="time" step={900} value={start} onChange={(e) => setStart(e.target.value)} />
					</Field>
					<Field data-invalid={error?.path === "endsAt"}>
						<FieldLabel htmlFor="be-end">End</FieldLabel>
						<Input id="be-end" type="time" step={900} value={end} onChange={(e) => setEnd(e.target.value)} />
					</Field>
				</div>
			</fieldset>
			{isEvent && (
				<label htmlFor="be-remind" className="flex items-center gap-3 text-sm text-cream-100">
					<Switch id="be-remind" checked={remind} onCheckedChange={setRemind} />
					Remind me 10 minutes before
				</label>
			)}
			{error && <FieldError>{error.message}</FieldError>}
			{editing.kind === "block" && editing.id && (
				<DoneSection
					editing={editing}
					id={editing.id}
					rate={types.find((t) => t.id === editing.blockTypeId)?.kcalPerHour}
					onDone={(kcal) => {
						onDone(editing.id as string, kcal);
						onClose();
					}}
					onUndone={() => {
						onUndone(editing.id as string);
						onClose();
					}}
				/>
			)}
			{!done && (
				<div className="flex items-center gap-2">
					<Button type="submit">{editing.id ? "Save" : isEvent ? "Add event" : "Add block"}</Button>
					<Button type="button" variant="ghost" onClick={onClose}>
						Cancel
					</Button>
					{editing.id && (
						<Button
							type="button"
							variant="ghost"
							size="icon-lg"
							className="ml-auto text-muted-foreground hover:text-cream-100"
							aria-label={isEvent ? "Delete event" : "Delete block"}
							onClick={() => {
								onDelete(editing);
								onClose();
							}}
						>
							<Trash2 />
						</Button>
					)}
				</div>
			)}
		</form>
	);
}

/** Mark a started block done (kcal prefilled from the type's rate), or undo it. */
function DoneSection({
	editing,
	id,
	rate,
	onDone,
	onUndone,
}: {
	editing: Extract<Editing, { kind: "block" }>;
	id: string;
	rate: number | null | undefined;
	onDone: (kcal: number) => void;
	onUndone: () => void;
}) {
	const span = { startsAt: editing.span.start.toISOString(), endsAt: editing.span.end.toISOString() };
	const [kcal, setKcal] = useState(String(kcalFor(rate, span.startsAt, span.endsAt)));
	const [error, setError] = useState<string>();
	if (editing.doneAt)
		return (
			<div className="flex items-center gap-2 border-t border-border pt-4">
				<p className="text-sm text-cream-100">
					<Check className="mr-1 inline size-4 align-[-3px]" aria-hidden />
					Done · {editing.kcal ?? 0} kcal earned
				</p>
				<Button type="button" variant="ghost" className="ml-auto" onClick={onUndone}>
					Undo done
				</Button>
			</div>
		);
	if (editing.span.start.getTime() > Date.now()) return null;
	const mark = () => {
		const parsed = blockDoneSchema.safeParse({ kcal: kcal === "" ? Number.NaN : Number(kcal) });
		if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Enter the kcal");
		onDone(parsed.data.kcal);
	};
	return (
		<div className="grid gap-2 border-t border-border pt-4">
			<Field data-invalid={Boolean(error)}>
				<FieldLabel htmlFor={`be-kcal-${id}`}>kcal burned</FieldLabel>
				<div className="flex gap-2">
					<Input
						id={`be-kcal-${id}`}
						type="number"
						inputMode="numeric"
						min={0}
						value={kcal}
						onChange={(e) => setKcal(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter") {
								e.preventDefault();
								mark();
							}
						}}
						aria-invalid={Boolean(error)}
					/>
					<Button type="button" variant="secondary" onClick={mark}>
						<Check aria-hidden /> Mark done
					</Button>
				</div>
				{error && <FieldError>{error}</FieldError>}
			</Field>
		</div>
	);
}
