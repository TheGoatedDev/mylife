import { z } from "zod";
import { blockRangeSchema } from "../blocks/blocks.schema";

export const FAST_PRESET_HOURS = [16, 18, 20, 24, 36] as const;
export const DEFAULT_FAST_GOAL_MIN = 16 * 60;
export const MAX_FAST_MIN = 7 * 24 * 60;
export const FAST_HISTORY_LIMIT = 30;

const goalMin = z
	.number()
	.int()
	.min(60, "At least 1 hour")
	.max(72 * 60, "72 hours at most")
	.multipleOf(15, "Use steps of 15 minutes");

/** Checks a fast's start/end pair after merging a patch. */
export function fastSpanIssue(startsAt: string, endsAt: string | null): string | undefined {
	if (endsAt === null) return;
	const min = (Date.parse(endsAt) - Date.parse(startsAt)) / 60_000;
	if (min <= 0) return "End must be after start";
	if (min > MAX_FAST_MIN) return "A fast can't be longer than 7 days";
}

export const fastStartSchema = z.object({ goalMin }).meta({ id: "FastStart" });
export type FastStart = z.infer<typeof fastStartSchema>;

export const fastPatchSchema = z
	.object({ startsAt: z.iso.datetime(), endsAt: z.iso.datetime(), goalMin })
	.partial()
	.meta({ id: "FastPatch" });
export type FastPatch = z.infer<typeof fastPatchSchema>;

/** With from/to: fasts overlapping the range (planned or actual). Without: the latest fasts already started. */
export const fastListQuerySchema = z
	.object({ from: z.iso.datetime().optional(), to: z.iso.datetime().optional() })
	.refine((q) => (q.from === undefined) === (q.to === undefined), { path: ["to"], message: "Give both from and to" })
	.refine((q) => !q.from || !q.to || blockRangeSchema.safeParse(q).success, {
		path: ["to"],
		message: "to must be after from, 42 days at most",
	});

export const fastSchema = z
	.object({
		id: z.string(),
		startsAt: z.iso.datetime(),
		/** Null while a manual fast runs. */
		endsAt: z.iso.datetime().nullable(),
		plannedStartsAt: z.iso.datetime().nullable(),
		plannedEndsAt: z.iso.datetime().nullable(),
		goalMin: z.number().int(),
		source: z.enum(["manual", "solver"]),
		pinned: z.boolean(),
	})
	.meta({ id: "Fast" });
export type Fast = z.infer<typeof fastSchema>;
