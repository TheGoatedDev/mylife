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
		/** When the owner marked it done; done blocks are locked until un-marked. */
		doneAt: z.iso.datetime().nullable(),
		/** kcal earned by marking it done. */
		kcal: z.number().int().nullable(),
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

export const MAX_BLOCK_KCAL = 5000;
export const blockDoneSchema = z
	.object({ kcal: z.number().int().min(0, "Can't be negative").max(MAX_BLOCK_KCAL, `${MAX_BLOCK_KCAL} at most`) })
	.meta({ id: "BlockDone" });
export type BlockDone = z.infer<typeof blockDoneSchema>;

/** kcal a block earns from its type's rate, rounded to whole kcal. */
export const kcalFor = (kcalPerHour: number | null | undefined, startsAt: string, endsAt: string) =>
	Math.round(((kcalPerHour ?? 0) * (Date.parse(endsAt) - Date.parse(startsAt))) / 3_600_000);
