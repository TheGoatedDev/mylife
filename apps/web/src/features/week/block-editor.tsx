import type { BlockType } from "@mylife/api-client";
import { blockInputSchema } from "@mylife/contracts";
import { format, parse } from "date-fns";
import { Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { kindStyle } from "@/features/block-types/kind";
import { cn } from "@/lib/utils";
import type { Span } from "./use-week-blocks";

export type Editing = {
	id?: string;
	blockTypeId: string;
	span: Span;
	anchor: DOMRect;
	returnFocus?: HTMLElement | null;
};

const toDate = (day: string, hm: string) => parse(`${day} ${hm}`, "yyyy-MM-dd HH:mm", new Date());

/** Keyboard-friendly form for a block: type, day, start, end. The pointer alternative to dragging. */
export function BlockEditor({
	editing,
	types,
	onClose,
	onSave,
	onDelete,
}: {
	editing: Editing | null;
	types: BlockType[];
	onClose: () => void;
	onSave: (blockTypeId: string, span: Span) => void;
	onDelete: (id: string) => void;
}) {
	// editing is cleared before the close animation ends, so remember where focus goes back to.
	const returnFocus = useRef<HTMLElement | null>(null);
	if (editing) returnFocus.current = editing.returnFocus ?? null;
	return (
		<Popover open={Boolean(editing)} onOpenChange={(open) => !open && onClose()}>
			{editing && (
				<PopoverAnchor
					className="pointer-events-none fixed"
					style={{
						left: editing.anchor.left,
						top: editing.anchor.top,
						width: editing.anchor.width,
						height: editing.anchor.height,
					}}
				/>
			)}
			<PopoverContent
				side="right"
				align="start"
				className="w-72"
				// No trigger element: hand focus back to the block or button that opened the editor.
				onCloseAutoFocus={(e) => {
					e.preventDefault();
					if (returnFocus.current?.isConnected) returnFocus.current.focus();
				}}
			>
				{editing && (
					<EditorForm
						key={editing.id ?? `new-${editing.span.start.toISOString()}`}
						editing={editing}
						types={types}
						onSave={onSave}
						onDelete={onDelete}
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
	onClose,
}: {
	editing: Editing;
	types: BlockType[];
	onSave: (blockTypeId: string, span: Span) => void;
	onDelete: (id: string) => void;
	onClose: () => void;
}) {
	const [typeId, setTypeId] = useState(editing.blockTypeId);
	const [day, setDay] = useState(format(editing.span.start, "yyyy-MM-dd"));
	const [start, setStart] = useState(format(editing.span.start, "HH:mm"));
	const [end, setEnd] = useState(format(editing.span.end, "HH:mm"));
	const [error, setError] = useState<{ path: string; message: string }>();

	const submit = (e: { preventDefault(): void }) => {
		e.preventDefault();
		const startAt = toDate(day, start);
		let endAt = toDate(day, end);
		if (endAt <= startAt) endAt = new Date(endAt.getTime() + 86_400_000); // ends after midnight
		const parsed = blockInputSchema.safeParse({
			blockTypeId: typeId,
			startsAt: Number.isNaN(startAt.getTime()) ? "" : startAt.toISOString(),
			endsAt: Number.isNaN(endAt.getTime()) ? "" : endAt.toISOString(),
		});
		if (!parsed.success) {
			const issue = parsed.error.issues[0];
			setError({ path: String(issue?.path[0] ?? ""), message: issue?.message ?? "Check the times" });
			return;
		}
		onSave(typeId, { start: startAt, end: endAt });
		onClose();
	};

	return (
		<form onSubmit={submit} noValidate className="grid gap-4">
			<h2 className="text-base font-semibold text-cream-100">{editing.id ? "Edit block" : "New block"}</h2>
			<Field>
				<FieldLabel htmlFor="be-type">Block type</FieldLabel>
				<Select value={typeId} onValueChange={setTypeId}>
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
			{error && <FieldError>{error.message}</FieldError>}
			<div className="flex items-center gap-2">
				<Button type="submit">{editing.id ? "Save" : "Add block"}</Button>
				<Button type="button" variant="ghost" onClick={onClose}>
					Cancel
				</Button>
				{editing.id && (
					<Button
						type="button"
						variant="ghost"
						size="icon-lg"
						className="ml-auto text-muted-foreground hover:text-cream-100"
						aria-label="Delete block"
						onClick={() => {
							onDelete(editing.id as string);
							onClose();
						}}
					>
						<Trash2 />
					</Button>
				)}
			</div>
		</form>
	);
}
