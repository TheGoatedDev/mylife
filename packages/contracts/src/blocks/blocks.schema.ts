import { z } from "zod";

export const SLOT_MIN = 15;
export const MAX_BLOCK_MIN = 24 * 60;

const onSlot = (iso: string) => {
	const d = new Date(iso);
	return d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0 && d.getUTCMinutes() % SLOT_MIN === 0;
};
export const slotTime = z.iso.datetime().refine(onSlot, `Times snap to ${SLOT_MIN} minutes`);

/** Checks a block's start/end pair; used by the create schema and by PATCH after merging. */
export function blockSpanIssue(startsAt: string, endsAt: string): string | undefined {
	const min = (Date.parse(endsAt) - Date.parse(startsAt)) / 60_000;
	if (min <= 0) return "End must be after start";
	if (min > MAX_BLOCK_MIN) return "A block can't be longer than 24 hours";
}

export const blockInputSchema = z
	.object({ blockTypeId: z.string().min(1), startsAt: slotTime, endsAt: slotTime })
	.superRefine((b, ctx) => {
		const issue = blockSpanIssue(b.startsAt, b.endsAt);
		if (issue) ctx.addIssue({ code: "custom", path: ["endsAt"], message: issue });
	})
	.meta({ id: "BlockInput" });
export type BlockInput = z.infer<typeof blockInputSchema>;

export const blockPatchSchema = z
	.object({ blockTypeId: z.string().min(1), startsAt: slotTime, endsAt: slotTime })
	.partial()
	.meta({ id: "BlockPatch" });
export type BlockPatch = z.infer<typeof blockPatchSchema>;

export const blockSchema = z
	.object({
		id: z.string(),
		blockTypeId: z.string(),
		startsAt: z.iso.datetime(),
		endsAt: z.iso.datetime(),
		pinned: z.boolean(),
		source: z.enum(["manual", "solver"]),
	})
	.meta({ id: "Block" });
export type Block = z.infer<typeof blockSchema>;

export const MAX_RANGE_DAYS = 42;
export const blockRangeSchema = z
	.object({ from: z.iso.datetime(), to: z.iso.datetime() })
	.refine((r) => Date.parse(r.to) > Date.parse(r.from), { path: ["to"], message: "to must be after from" })
	.refine((r) => Date.parse(r.to) - Date.parse(r.from) <= MAX_RANGE_DAYS * 86_400_000, {
		path: ["to"],
		message: `Range is ${MAX_RANGE_DAYS} days at most`,
	});
